// What this browser says about the machine it runs on. Sent with each event to the self-hosted tracker only
// (pulse.leff.in, never Umami Cloud), so a returning visitor can be recognised without a cookie.
// Nothing is read from or written to the browser's storage. Every part is optional: a browser that refuses
// one (Safari, Brave and Firefox blur some on purpose) just leaves it empty.

export type Fingerprint = Record<string, string | number>;

// cyrb53: a small, fast, well-spread string hash (not cryptographic, it only shortens long values)
function hash(text: string): string {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
        const c = text.charCodeAt(i);
        h1 = Math.imul(h1 ^ c, 2654435761);
        h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

function attempt<T>(read: () => T, otherwise: T): T {
    try { return read(); } catch { return otherwise; }
}

// The graphics chip, as WebGL names it
function gpu(): string {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return "";
    // Firefox names the chip in RENDERER and warns about the extension. Chrome and Safari only name it there.
    let renderer = String(gl.getParameter(gl.RENDERER) || "");
    if (!renderer || renderer === "WebKit WebGL") {
        const info = gl.getExtension("WEBGL_debug_renderer_info");
        if (info) renderer = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) || renderer);
    }
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return renderer.slice(0, 160);
}

// A small drawing: the same code comes out a few pixels different on each graphics stack and font renderer
function canvas(): string {
    const el = document.createElement("canvas");
    el.width = 240; el.height = 60;
    const ctx = el.getContext("2d");
    if (!ctx) return "";
    const fade = ctx.createLinearGradient(0, 0, 240, 60);
    fade.addColorStop(0, "#da1f26"); fade.addColorStop(1, "#1f8fda");
    ctx.fillStyle = fade; ctx.fillRect(0, 0, 240, 60);
    ctx.textBaseline = "alphabetic";
    ctx.font = "italic 18px Georgia, serif"; ctx.fillStyle = "#272726";
    ctx.fillText("leff.in, quick brown fox \u{1F98A}", 4, 24);
    ctx.font = "15px Arial, sans-serif"; ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
    ctx.fillText("Sphinx of black quartz 1234567890", 6, 48);
    ctx.globalCompositeOperation = "multiply";
    ctx.beginPath(); ctx.arc(200, 30, 22, 0, Math.PI * 2); ctx.fillStyle = "#e0ebec"; ctx.fill();
    return hash(el.toDataURL());
}

// Which of these fonts are installed, told by whether text changes width when one is asked for first
const FONTS = [
    "Arial", "Helvetica Neue", "Segoe UI", "Calibri", "Cambria", "Consolas", "Tahoma", "Verdana", "Georgia",
    "Garamond", "Futura", "Gill Sans", "Optima", "Avenir", "Avenir Next", "Menlo", "Monaco", "Roboto", "Ubuntu",
    "DejaVu Sans", "Noto Sans", "Liberation Sans", "Cantarell", "Fira Code", "JetBrains Mono", "Source Code Pro",
    "Inter", "Proxima Nova", "Gotham", "Akzidenz-Grotesk", "Univers", "Didot", "Baskerville", "Palatino",
    "Rockwell", "Century Gothic", "Franklin Gothic Medium", "Lucida Grande", "Trebuchet MS", "Comic Sans MS",
    "Impact", "Bahnschrift", "Malgun Gothic", "MS Gothic", "Yu Gothic", "PingFang SC", "Hiragino Sans",
    "Microsoft YaHei", "SimSun", "Nirmala UI", "Kohinoor Devanagari", "Mangal", "Latha", "Open Sans", "Lato",
    "Montserrat", "Helvetica Now Display", "Graphik", "Circular Std", "SF Pro Text", "IBM Plex Sans", "Courier Prime",
];
function fonts(): string {
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) return "";
    const sample = "mmMwWLliI0O&1 The quick brown fox", bases = ["monospace", "serif", "sans-serif"];
    const width = (font: string) => { ctx.font = `72px ${font}`; return ctx.measureText(sample).width; };
    const plain = bases.map(width);
    const found = FONTS.filter((name) => bases.some((base, i) => width(`"${name}", ${base}`) !== plain[i]));
    return found.length ? `${found.length}.${hash(found.join(","))}` : "";
}

let known: Fingerprint | undefined;

export function fingerprint(): Fingerprint {
    if (known) return known;
    const nav = navigator;
    const media = (query: string) => attempt(() => window.matchMedia(query).matches, false);
    known = {
        platform: attempt(() => nav.platform, ""),
        cores: attempt(() => nav.hardwareConcurrency || "", ""),
        memory: attempt(() => (Reflect.get(nav, "deviceMemory") as number | undefined) || "", ""),
        touch: attempt(() => nav.maxTouchPoints, 0),
        languages: attempt(() => (nav.languages || []).join(","), ""),
        gpu: attempt(gpu, ""),
        fonts: attempt(fonts, ""),
        canvas: attempt(canvas, ""),
        timezone: attempt(() => Intl.DateTimeFormat().resolvedOptions().timeZone, ""),
        screen: attempt(() => `${screen.width}x${screen.height}`, ""),
        depth: attempt(() => screen.colorDepth, 0),
        ratio: attempt(() => Math.round(window.devicePixelRatio * 100) / 100, 0),
        gamut: media("(color-gamut: rec2020)") ? "rec2020" : media("(color-gamut: p3)") ? "p3" : "srgb",
        pointer: media("(pointer: fine)") ? "fine" : media("(pointer: coarse)") ? "coarse" : "none",
    };
    return known;
}
