"""Local, short-lived llama.cpp runner for the Flash Dial lyrics editor."""
import asyncio
import atexit
import json
import logging
import os
from pathlib import Path
import secrets
import socket
import subprocess
import time

from aiohttp import web, ClientSession, ClientTimeout, ClientError, ClientConnectorError
import folder_paths
from server import PromptServer
from . import lyrics_ai, caption_ai, ai_settings as ai

PREFIX = "/ace-flash-dial/lyrics"
SETTINGS = "/ace-flash-dial/ai-settings"


def settings_file(req):
    return Path(PromptServer.instance.user_manager.get_request_user_filepath(req, ai.FILENAME))


async def settings(req):
    path = settings_file(req)
    available = await asyncio.to_thread(ai.devices, folder_paths.models_dir)
    invalid = False
    if req.method == "POST":
        if req.content_type != "application/json":
            raise web.HTTPUnsupportedMediaType()
        try:
            prefs = ai.validate(await req.json())
            for key, group in available.items():
                if prefs[key] != "auto" and prefs[key] not in group:
                    raise ValueError(key)
            ai.save(path, prefs)
        except ValueError:
            return web.json_response({"error":"settings"}, status=400)
    else:
        try:
            prefs = ai.load(path)
        except ValueError:
            prefs, invalid = ai.DEFAULTS, True
    return web.json_response(dict(settings=prefs, defaults=ai.DEFAULTS, ranges=ai.RANGES,
                                  limits=ai.LIMITS, choices=ai.describe(available), invalid=invalid,
                                  busy=runner.job is not None), headers={"Cache-Control":"no-store"})


class Runner:
    def __init__(self):
        self.process = None
        self.job = None
        self.task = None

    def unload(self):
        proc = self.process
        if proc and proc.poll() is None:
            proc.kill()
            proc.wait(timeout=5)
        if proc:
            logging.info("Flash Dial unloaded lyrics model (PID %s)", proc.pid)
        self.process = None

    async def generate(self, data, prefs):
        arrange = data["action"] == "arrange"
        caption = data["action"] == "caption"
        build = lyrics_ai.arrange if arrange else lyrics_ai.write
        if not caption:
            payload, merge = build(data, secrets.randbits(31))
            if payload is None:
                return dict(answers=[merge({})], trace=[])
        selected = ai.resolve(await asyncio.to_thread(ai.devices, folder_paths.models_dir), prefs)
        trace = []
        model = selected["model"]
        with socket.socket() as sock:
            sock.bind(("127.0.0.1",0))
            port = sock.getsockname()[1]
        token = secrets.token_hex(24)
        args = ai.command(selected["runtime"], model, prefs, port, token)
        self.process = subprocess.Popen(args, creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0),
                                        stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        logging.info("Flash Dial loading %s (PID %s, loopback port %s)", Path(model).name, self.process.pid, port)
        url = f"http://127.0.0.1:{port}"
        answers = []
        async with ClientSession(headers={"Authorization": "Bearer "+token, "Connection":"close"}, timeout=ClientTimeout(total=120)) as client:
            deadline = time.monotonic()+60
            while time.monotonic()<deadline:
                if self.process.poll() is not None:
                    raise ValueError("load")
                try:
                    async with client.get(url+"/health",timeout=2,allow_redirects=False) as res:
                        if res.status == 200:
                            break
                except (ClientConnectorError, asyncio.TimeoutError):
                    pass
                await asyncio.sleep(.15)
            else:
                raise ValueError("load")
            async def infer(payload):
                trace.append(ai.configure(payload, prefs, data["action"], len(trace)))
                async with client.post(url+"/v1/chat/completions",json=payload,allow_redirects=False) as res:
                    if res.status != 200:
                        raise ValueError("context" if res.status in (400,413) else "infer")
                    choice = (await res.json())["choices"][0]
                if choice["finish_reason"] != "stop":
                    raise ValueError("format")
                return json.loads(choice["message"]["content"])

            if caption:
                result = await caption_ai.generate(data, infer)
                return dict(result, trace=trace, model=model.name)
            count = 2 if data.get("quality") and not arrange else 1
            for _ in range(count+1):
                try:
                    value = await infer(payload)
                except ValueError as exc:
                    if str(exc) != "format" and not isinstance(exc, json.JSONDecodeError):
                        raise
                    continue
                try:
                    answer = merge(value)
                except (KeyError, ValueError, TypeError):
                    continue
                if answer not in answers:
                    answers.append(answer)
                if len(answers)==count:
                    break
        if not answers:
            raise ValueError("format")
        return dict(answers=answers, trace=trace, model=model.name)


runner = Runner()
atexit.register(runner.unload)


async def endpoint(req):
    if req.content_type != "application/json":
        raise web.HTTPUnsupportedMediaType()
    data = await req.json()
    if not isinstance(data,dict) or not isinstance(data.get("job"),str) or not data["job"]:
        raise web.HTTPBadRequest()
    if data.get("action") == "stop":
        if runner.job == data["job"] and runner.task and not runner.task.done():
            runner.task.cancel()
        return web.json_response({"stopping": True})
    if (data.get("action") not in ("write","arrange","caption") or not all(isinstance(data.get(k),str) for k in ("text","voice","style"))
            or not all(isinstance(data.get(k,""),str) for k in ("base","caption","meter"))
            or data.get("delivery","song") not in ("song","speech","bed")
            or (data.get("bpm") is not None and type(data["bpm"]) not in (int,float))
            or type(data.get("seconds")) not in (int,float) or not 0 < data["seconds"] <= 600
            or data.get("position","auto") not in ("auto","first","last","verse","chorus")
            or not isinstance(data.get("phrase",""),str) or len(data.get("phrase","").splitlines())>1):
        raise web.HTTPBadRequest()
    if not data["text"].strip():
        return web.json_response({"error":"empty"},status=400)
    if runner.job is not None or PromptServer.instance.prompt_queue.get_tasks_remaining():
        return web.json_response({"error":"busy"},status=409)
    try:
        prefs = ai.load(settings_file(req))
    except (ValueError, OSError):
        return web.json_response({"error":"settings"}, status=422)
    runner.job = data["job"]
    runner.task = asyncio.create_task(runner.generate(data, prefs))
    try:
        answers = await runner.task
        return web.json_response(answers)
    except asyncio.CancelledError:
        return web.json_response({"error":"cancelled"},status=409)
    except ValueError as exc:
        code = str(exc)
        return web.json_response({"error":code if code in ("model","runtime","load","format","empty","context") else "infer"},status=422)
    except (OSError, ClientError, asyncio.TimeoutError, KeyError, IndexError, TypeError):
        logging.exception("Flash Dial lyrics generation failed")
        return web.json_response({"error":"infer"},status=500)
    finally:
        runner.unload()
        runner.job = runner.task = None


PromptServer.instance.routes.post(PREFIX)(endpoint)

PromptServer.instance.routes.get(SETTINGS)(settings)
PromptServer.instance.routes.post(SETTINGS)(settings)
