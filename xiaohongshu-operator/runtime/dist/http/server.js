import crypto from "node:crypto";
import http from "node:http";
import { ZodError } from "zod";
import { inspectBrowserSetup, resolveConfig } from "../config.js";
import { toolInputSchemas } from "../contracts.js";
import { ToolError, errorToResponse } from "../errors.js";
import { createRuntime } from "../runtime.js";
import { toolRegistry } from "../tool-registry.js";
function sendJson(response, statusCode, payload) {
    response.statusCode = statusCode;
    response.setHeader("Content-Type", "application/json; charset=utf-8");
    response.end(JSON.stringify(payload, null, 2));
}
async function readJson(request) {
    const chunks = [];
    for await (const chunk of request) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const body = Buffer.concat(chunks).toString("utf8").trim();
    return body ? JSON.parse(body) : {};
}
export function startHttpServer(options) {
    const server = http.createServer(async (request, response) => {
        response.setHeader("Access-Control-Allow-Origin", "*");
        response.setHeader("Access-Control-Allow-Headers", "Content-Type");
        response.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
        if (request.method === "OPTIONS") {
            response.statusCode = 204;
            response.end();
            return;
        }
        const url = new URL(request.url ?? "/", `http://${options.host}:${options.port}`);
        try {
            if (request.method === "GET" && url.pathname === "/health") {
                sendJson(response, 200, { ok: true });
                return;
            }
            if (request.method === "GET" && url.pathname === "/doctor") {
                const config = resolveConfig();
                sendJson(response, 200, {
                    ok: true,
                    config,
                    browser: inspectBrowserSetup(config),
                });
                return;
            }
            if (request.method === "GET" && url.pathname === "/tools") {
                sendJson(response, 200, {
                    ok: true,
                    tools: Object.entries(toolRegistry).map(([name, metadata]) => ({
                        name,
                        ...metadata,
                    })),
                });
                return;
            }
            if (request.method === "GET" && url.pathname.startsWith("/tools/")) {
                const toolName = decodeURIComponent(url.pathname.slice("/tools/".length));
                if (!(toolName in toolRegistry)) {
                    throw new ToolError("UNSUPPORTED", `Unsupported tool: ${toolName}`);
                }
                sendJson(response, 200, { ok: true, tool: toolName, ...toolRegistry[toolName] });
                return;
            }
            if (request.method === "GET" && url.pathname.startsWith("/templates/")) {
                const toolName = decodeURIComponent(url.pathname.slice("/templates/".length));
                if (!(toolName in toolRegistry)) {
                    throw new ToolError("UNSUPPORTED", `Unsupported tool: ${toolName}`);
                }
                sendJson(response, 200, { ok: true, tool: toolName, input: toolRegistry[toolName].exampleInput });
                return;
            }
            if (request.method === "POST" && url.pathname === "/run") {
                const body = await readJson(request);
                if (!body.tool || !(body.tool in toolInputSchemas)) {
                    throw new ToolError("UNSUPPORTED", `Unsupported tool: ${body.tool ?? "<missing>"}`);
                }
                const toolName = body.tool;
                const runtime = createRuntime();
                const runId = crypto.randomUUID();
                const createdAt = new Date().toISOString();
                try {
                    const parsedInput = toolInputSchemas[toolName].parse(body.input ?? {});
                    const data = await runtime.service.execute(toolName, parsedInput);
                    const payload = { ok: true, tool: toolName, data };
                    runtime.db.insertActionRun({
                        id: runId,
                        toolName,
                        status: "success",
                        requestJson: JSON.stringify(body.input ?? {}),
                        responseJson: JSON.stringify(payload),
                        createdAt,
                    });
                    sendJson(response, 200, payload);
                }
                catch (error) {
                    const normalizedError = error instanceof ZodError
                        ? new ToolError("VALIDATION_ERROR", "Input validation failed.", error.issues)
                        : error;
                    const payload = errorToResponse(normalizedError);
                    runtime.db.insertActionRun({
                        id: runId,
                        toolName,
                        status: "error",
                        requestJson: JSON.stringify(body.input ?? {}),
                        responseJson: JSON.stringify(payload),
                        createdAt,
                    });
                    sendJson(response, 400, payload);
                }
                finally {
                    runtime.close();
                }
                return;
            }
            sendJson(response, 404, {
                ok: false,
                error: {
                    code: "NOT_FOUND",
                    message: `Unknown route: ${request.method ?? "GET"} ${url.pathname}`,
                },
            });
        }
        catch (error) {
            const normalizedError = error instanceof ZodError
                ? new ToolError("VALIDATION_ERROR", "Input validation failed.", error.issues)
                : error;
            sendJson(response, 400, errorToResponse(normalizedError));
        }
    });
    server.listen(options.port, options.host);
    return server;
}
