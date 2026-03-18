import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { ToolError } from "../errors.js";
async function safeJson(response) {
    const text = await response.text();
    try {
        return JSON.parse(text);
    }
    catch {
        throw new ToolError("NETWORK_ERROR", "Provider returned a non-JSON response.", {
            status: response.status,
            body: text.slice(0, 500),
        });
    }
}
async function downloadBinary(url) {
    const response = await fetch(url, {
        headers: {
            "User-Agent": "Mozilla/5.0",
        },
    });
    if (!response.ok) {
        throw new ToolError("NETWORK_ERROR", `Failed to download generated image: ${url}`, {
            status: response.status,
        });
    }
    return Buffer.from(await response.arrayBuffer());
}
async function writeGeneratedImage(tempDir, binary, suffix = "png") {
    await fs.mkdir(tempDir, { recursive: true });
    const filePath = path.join(tempDir, `ai-image-${crypto.randomUUID()}.${suffix}`);
    await fs.writeFile(filePath, binary);
    return filePath;
}
export class ImageProviderSuite {
    tempDir;
    constructor(tempDir) {
        this.tempDir = tempDir;
    }
    getAvailability() {
        return {
            ai: Boolean(process.env.OPENAI_API_KEY),
            gallery: Boolean(process.env.PEXELS_API_KEY),
        };
    }
    async acquireImages(plan, preferredSource) {
        const selected = [];
        const availability = this.getAvailability();
        const firstPrompt = plan.aiPrompts[0];
        if ((preferredSource === "hybrid" || preferredSource === "ai") && availability.ai && firstPrompt) {
            const aiImage = await this.generateOpenAiImage(firstPrompt);
            if (aiImage) {
                selected.push(aiImage);
            }
        }
        if ((preferredSource === "hybrid" || preferredSource === "gallery") && availability.gallery && plan.galleryQueries.length > 0) {
            const galleryImages = await this.searchPexelsImages(plan.galleryQueries.slice(0, 2), preferredSource === "gallery" ? 3 : 2);
            selected.push(...galleryImages);
        }
        return selected;
    }
    async generateOpenAiImage(prompt) {
        const apiKey = process.env.OPENAI_API_KEY;
        if (!apiKey) {
            return undefined;
        }
        const response = await fetch(process.env.OPENAI_IMAGE_API_URL ?? "https://api.openai.com/v1/images/generations", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model: process.env.OPENAI_IMAGE_MODEL ?? "gpt-image-1",
                prompt,
                size: process.env.OPENAI_IMAGE_SIZE ?? "1024x1536",
            }),
        });
        if (!response.ok) {
            const errorBody = await response.text();
            throw new ToolError("NETWORK_ERROR", "OpenAI image generation request failed.", {
                status: response.status,
                body: errorBody.slice(0, 500),
            });
        }
        const payload = await safeJson(response);
        const first = payload.data?.[0];
        if (!first) {
            return undefined;
        }
        if (first.b64_json) {
            const localPath = await writeGeneratedImage(this.tempDir, Buffer.from(first.b64_json, "base64"));
            return {
                source: "ai",
                localPath,
                prompt: first.revised_prompt ?? prompt,
                provider: "openai-images",
            };
        }
        if (first.url) {
            const binary = await downloadBinary(first.url);
            const localPath = await writeGeneratedImage(this.tempDir, binary);
            return {
                source: "ai",
                localPath,
                url: first.url,
                prompt: first.revised_prompt ?? prompt,
                provider: "openai-images",
            };
        }
        return undefined;
    }
    async searchPexelsImages(queries, limit) {
        const apiKey = process.env.PEXELS_API_KEY;
        if (!apiKey) {
            return [];
        }
        const selected = [];
        for (const query of queries) {
            if (selected.length >= limit) {
                break;
            }
            const url = new URL("https://api.pexels.com/v1/search");
            url.searchParams.set("query", query);
            url.searchParams.set("per_page", String(Math.min(limit, 5)));
            url.searchParams.set("orientation", "portrait");
            const response = await fetch(url, {
                headers: {
                    Authorization: apiKey,
                },
            });
            if (!response.ok) {
                const errorBody = await response.text();
                throw new ToolError("NETWORK_ERROR", "Pexels search request failed.", {
                    status: response.status,
                    body: errorBody.slice(0, 500),
                });
            }
            const payload = await safeJson(response);
            for (const photo of payload.photos ?? []) {
                const imageUrl = photo.src?.large2x ?? photo.src?.large ?? photo.src?.original;
                if (!imageUrl || selected.some((item) => item.url === imageUrl)) {
                    continue;
                }
                selected.push({
                    source: "gallery",
                    url: imageUrl,
                    prompt: photo.alt ?? query,
                    provider: "pexels",
                });
                if (selected.length >= limit) {
                    break;
                }
            }
        }
        return selected;
    }
}
