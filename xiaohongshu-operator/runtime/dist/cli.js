import crypto from "node:crypto";
import fs from "node:fs";
import { Command } from "commander";
import { ZodError } from "zod";
import { ensureDirectories, inspectBrowserSetup, resolveConfig } from "./config.js";
import { toolInputSchemas } from "./contracts.js";
import { ToolError, errorToResponse } from "./errors.js";
import { createRuntime } from "./runtime.js";
import { toolRegistry } from "./tool-registry.js";
import { startHttpServer } from "./http/server.js";
const program = new Command();
program
    .name("xhs-skill-runtime")
    .description("CLI runtime for Xiaohongshu publishing, research, growth feedback, natural-language intent handling, and local HTTP serving.");
program
    .command("list")
    .description("List supported tools.")
    .action(() => {
    console.log(JSON.stringify({
        tools: Object.entries(toolRegistry).map(([name, meta]) => ({
            name,
            category: meta.category,
            sideEffect: meta.sideEffect,
            summary: meta.summary,
        })),
    }, null, 2));
});
program
    .command("describe")
    .description("Describe one tool or all tools.")
    .option("--tool <tool>", "Tool name")
    .action((options) => {
    if (options.tool) {
        if (!(options.tool in toolRegistry)) {
            throw new ToolError("UNSUPPORTED", `Unsupported tool: ${options.tool}`);
        }
        const toolName = options.tool;
        console.log(JSON.stringify({
            name: toolName,
            ...toolRegistry[toolName],
        }, null, 2));
        return;
    }
    console.log(JSON.stringify(toolRegistry, null, 2));
});
program
    .command("template")
    .description("Print example JSON payload for a tool.")
    .requiredOption("--tool <tool>", "Tool name")
    .action((options) => {
    if (!(options.tool in toolRegistry)) {
        throw new ToolError("UNSUPPORTED", `Unsupported tool: ${options.tool}`);
    }
    const toolName = options.tool;
    console.log(JSON.stringify(toolRegistry[toolName].exampleInput, null, 2));
});
program
    .command("doctor")
    .description("Inspect local runtime configuration, browser availability, and data directories.")
    .action(() => {
    const config = resolveConfig();
    ensureDirectories(config);
    console.log(JSON.stringify({
        cwd: process.cwd(),
        node: process.version,
        config,
        browser: inspectBrowserSetup(config),
        directories: {
            dataDirExists: fs.existsSync(config.dataDir),
            tempDirExists: fs.existsSync(config.tempDir),
            profilesDirExists: fs.existsSync(config.profilesDir),
            dbExists: fs.existsSync(config.dbPath),
        },
    }, null, 2));
});
program
    .command("run")
    .description("Run a Xiaohongshu tool with JSON input.")
    .requiredOption("--tool <tool>", "Tool name")
    .option("--input <input>", "JSON input payload", "{}")
    .option("--input-file <path>", "Path to a JSON payload file")
    .action(async (options) => {
    const runtime = createRuntime();
    const runId = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    try {
        if (!(options.tool in toolInputSchemas)) {
            throw new ToolError("UNSUPPORTED", `Unsupported tool: ${options.tool}`);
        }
        const toolName = options.tool;
        const rawInputText = options.inputFile ? fs.readFileSync(options.inputFile, "utf8") : options.input;
        const rawInput = JSON.parse(rawInputText);
        const parsedInput = toolInputSchemas[toolName].parse(rawInput);
        const data = await runtime.service.execute(toolName, parsedInput);
        const response = { ok: true, tool: toolName, data };
        runtime.db.insertActionRun({
            id: runId,
            toolName,
            status: "success",
            requestJson: JSON.stringify(rawInput),
            responseJson: JSON.stringify(response),
            createdAt,
        });
        console.log(JSON.stringify(response, null, 2));
    }
    catch (error) {
        const normalizedError = error instanceof ZodError
            ? new ToolError("VALIDATION_ERROR", "Input validation failed.", error.issues)
            : error;
        const response = errorToResponse(normalizedError);
        runtime.db.insertActionRun({
            id: runId,
            toolName: options.tool,
            status: "error",
            requestJson: options.inputFile ? fs.readFileSync(options.inputFile, "utf8") : options.input,
            responseJson: JSON.stringify(response),
            createdAt,
        });
        console.log(JSON.stringify(response, null, 2));
        process.exitCode = 1;
    }
    finally {
        runtime.close();
    }
});
program
    .command("serve")
    .description("Start a local HTTP wrapper for agent platforms that prefer HTTP tools over CLI.")
    .option("--host <host>", "Bind host", "127.0.0.1")
    .option("--port <port>", "Bind port", "8787")
    .action((options) => {
    const port = Number(options.port);
    if (!Number.isInteger(port) || port <= 0 || port > 65535) {
        throw new ToolError("VALIDATION_ERROR", `Invalid port: ${options.port}`);
    }
    const server = startHttpServer({
        host: options.host,
        port,
    });
    server.on("listening", () => {
        console.log(JSON.stringify({
            ok: true,
            mode: "http",
            host: options.host,
            port,
            endpoints: {
                health: `http://${options.host}:${port}/health`,
                doctor: `http://${options.host}:${port}/doctor`,
                tools: `http://${options.host}:${port}/tools`,
                run: `http://${options.host}:${port}/run`,
            },
        }, null, 2));
    });
});
await program.parseAsync(process.argv);
