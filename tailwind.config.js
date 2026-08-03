import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface RouterConfig {
  host: string;
  api_port: number;
  username: string;
  password: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const body = await req.json();
    const { action, router, command } = body;

    if (!router) {
      return new Response(JSON.stringify({ success: false, error: "Router config required" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const config: RouterConfig = router;

    switch (action) {
      case "test": {
        const result = await testConnection(config);
        return new Response(JSON.stringify(result), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      case "execute": {
        const result = await executeCommand(config, command ?? "/system/identity/print");
        return new Response(JSON.stringify(result), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      case "pppoe_active": {
        const result = await executeCommand(config, "/ppp/active/print");
        return new Response(JSON.stringify(result), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      case "pppoe_secret": {
        const result = await executeCommand(config, "/ppp/secret/print");
        return new Response(JSON.stringify(result), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      case "interface_print": {
        const result = await executeCommand(config, "/interface/print");
        return new Response(JSON.stringify(result), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      case "pppoe_add": {
        const { name, password, service, profile } = body;
        const cmd = `/ppp/secret/add =name=${name} =password=${password} =service=${service ?? "pppoe"} =profile=${profile ?? "default"}`;
        const result = await executeCommand(config, cmd);
        return new Response(JSON.stringify(result), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      case "pppoe_remove": {
        const { name } = body;
        const findResult = await executeCommand(config, `/ppp/secret/print ?name=${name}`);
        if (!findResult.success) {
          return new Response(JSON.stringify(findResult), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        const items = findResult.data ?? [];
        if (items.length === 0) {
          return new Response(JSON.stringify({ success: false, error: "PPPoE secret not found" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        const id = items[0][".id"];
        const result = await executeCommand(config, `/ppp/secret/remove =numbers=${id}`);
        return new Response(JSON.stringify(result), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      case "pppoe_enable": {
        const { name } = body;
        const findResult = await executeCommand(config, `/ppp/secret/print ?name=${name}`);
        if (!findResult.success || (findResult.data ?? []).length === 0) {
          return new Response(JSON.stringify({ success: false, error: "Not found" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        const id = findResult.data[0][".id"];
        const result = await executeCommand(config, `/ppp/secret/enable =numbers=${id}`);
        return new Response(JSON.stringify(result), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      case "pppoe_disable": {
        const { name } = body;
        const findResult = await executeCommand(config, `/ppp/secret/print ?name=${name}`);
        if (!findResult.success || (findResult.data ?? []).length === 0) {
          return new Response(JSON.stringify({ success: false, error: "Not found" }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
        const id = findResult.data[0][".id"];
        const result = await executeCommand(config, `/ppp/secret/disable =numbers=${id}`);
        return new Response(JSON.stringify(result), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      default:
        return new Response(JSON.stringify({ success: false, error: "Unknown action" }), {
          status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
    }
  } catch (err) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});

// ===== RouterOS API Protocol Implementation =====
// Reference: https://wiki.mikrotik.com/wiki/Manual:API
// Each word: [length][data]  (NO trailing zero)
// End of sentence: [0x00] (a zero-length word)

function encodeLength(len: number): Uint8Array {
  if (len < 0x80) {
    return new Uint8Array([len]);
  } else if (len < 0x4000) {
    return new Uint8Array([0x80 | (len >> 8), len & 0xff]);
  } else if (len < 0x200000) {
    return new Uint8Array([0xc0 | (len >> 16), (len >> 8) & 0xff, len & 0xff]);
  } else if (len < 0x10000000) {
    return new Uint8Array([0xe0 | (len >> 24), (len >> 16) & 0xff, (len >> 8) & 0xff, len & 0xff]);
  } else {
    return new Uint8Array([0xf0, (len >> 24) & 0xff, (len >> 16) & 0xff, (len >> 8) & 0xff, len & 0xff]);
  }
}

async function writeWord(conn: Deno.Conn, word: string): Promise<void> {
  const encoded = new TextEncoder().encode(word);
  const lenBytes = encodeLength(encoded.length);
  const data = new Uint8Array(lenBytes.length + encoded.length);
  data.set(lenBytes, 0);
  data.set(encoded, lenBytes.length);
  await conn.write(data);
}

async function writeSentence(conn: Deno.Conn, words: string[]): Promise<void> {
  for (const word of words) {
    await writeWord(conn, word);
  }
  // End of sentence: zero-length word (single 0x00 byte)
  await conn.write(new Uint8Array([0]));
}

async function readLength(conn: Deno.Conn): Promise<number> {
  const firstByte = new Uint8Array(1);
  await readExact(conn, firstByte, 1);
  let len = firstByte[0];
  if ((len & 0x80) === 0) {
    return len;
  } else if ((len & 0xc0) === 0x80) {
    len &= 0x3f;
    const b = new Uint8Array(1);
    await readExact(conn, b, 1);
    return (len << 8) | b[0];
  } else if ((len & 0xe0) === 0xc0) {
    len &= 0x1f;
    const b = new Uint8Array(2);
    await readExact(conn, b, 2);
    return (len << 16) | (b[0] << 8) | b[1];
  } else if ((len & 0xf0) === 0xe0) {
    len &= 0x0f;
    const b = new Uint8Array(3);
    await readExact(conn, b, 3);
    return (len << 24) | (b[0] << 16) | (b[1] << 8) | b[2];
  } else {
    const b = new Uint8Array(4);
    await readExact(conn, b, 4);
    return (b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3];
  }
}

async function readExact(conn: Deno.Conn, buf: Uint8Array, need: number): Promise<void> {
  let total = 0;
  while (total < need) {
    const n = await conn.read(buf.subarray(total, need));
    if (n === null) throw new Error("Connection closed");
    total += n;
  }
}

async function readWord(conn: Deno.Conn): Promise<string> {
  const len = await readLength(conn);
  if (len === 0) return "";
  const buf = new Uint8Array(len);
  await readExact(conn, buf, len);
  return new TextDecoder().decode(buf);
}

async function readSentence(conn: Deno.Conn): Promise<string[]> {
  const words: string[] = [];
  while (true) {
    const word = await readWord(conn);
    if (word === "") break;
    words.push(word);
  }
  return words;
}

function parseReply(words: string[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const word of words) {
    if (word.startsWith("!re") || word.startsWith("!trap") || word.startsWith("!done")) continue;
    if (word.startsWith("=")) {
      const idx = word.indexOf("=", 1);
      if (idx > 0) {
        result[word.slice(1, idx)] = word.slice(idx + 1);
      }
    } else if (word.startsWith(".")) {
      const idx = word.indexOf("=", 1);
      if (idx > 0) {
        result[word.slice(0, idx)] = word.slice(idx + 1);
      }
    }
  }
  return result;
}

async function executeCommand(config: RouterConfig, command: string): Promise<{ success: boolean; data?: Record<string, string>[]; error?: string }> {
  let conn: Deno.Conn | null = null;
  try {
    conn = await Deno.connect({
      hostname: config.host,
      port: config.api_port,
      transport: "tcp",
    });

    // Modern RouterOS 6.43+ login: send credentials with /login
    await writeSentence(conn, ["/login", `=name=${config.username}`, `=password=${config.password}`]);
    const authReply = await readSentence(conn);

    if (authReply.some((w) => w.startsWith("!trap"))) {
      const errMsg = authReply.find((w) => w.startsWith("=message="))?.slice(9) ?? "Authentication failed";
      return { success: false, error: errMsg };
    }

    // Check if challenge-response is needed (pre-6.43)
    const ret = authReply.find((w) => w.startsWith("=ret="));
    if (ret) {
      const challenge = ret.slice(5);
      const encoded = new TextEncoder().encode("\x00" + config.password + challenge);
      const hashBuffer = await crypto.subtle.digest("MD5", encoded);
      const hashHex = Array.from(new Uint8Array(hashBuffer)).map((b) => b.toString(16).padStart(2, "0")).join("");
      await writeSentence(conn, ["/login", `=name=${config.username}`, `=response=00${hashHex}`]);
      const chapReply = await readSentence(conn);
      if (chapReply.some((w) => w.startsWith("!trap"))) {
        return { success: false, error: "Authentication failed" };
      }
    }

    // Send command
    const parts = command.split(" ").filter((p) => p.length > 0);
    await writeSentence(conn, parts);

    // Read all replies
    const results: Record<string, string>[] = [];
    let done = false;
    while (!done) {
      const sentence = await readSentence(conn);
      if (sentence.length === 0) break;
      if (sentence.some((w) => w === "!done")) {
        done = true;
        if (sentence.some((w) => w.startsWith("=") || w.startsWith("."))) {
          results.push(parseReply(sentence));
        }
      } else if (sentence.some((w) => w === "!re")) {
        results.push(parseReply(sentence));
      } else if (sentence.some((w) => w === "!trap")) {
        const errMsg = sentence.find((w) => w.startsWith("=message="))?.slice(9) ?? "Command failed";
        return { success: false, error: errMsg };
      }
    }

    return { success: true, data: results };
  } catch (err) {
    const msg = err.message || String(err);
    let friendly = msg;
    if (msg.includes("timed out") || msg.includes("timeout")) {
      friendly = `Koneksi timeout ke ${config.host} - pastikan IP benar, API service aktif, dan port tidak diblokir firewall`;
    } else if (msg.includes("refused")) {
      friendly = `Koneksi ditolak oleh ${config.host} - pastikan API service aktif di MikroTik`;
    } else if (msg.includes("not found") || msg.includes("ENOTFOUND")) {
      friendly = `Host tidak ditemukan: ${config.host}`;
    } else if (msg.includes("unreachable") || msg.includes("EHOSTUNREACH")) {
      friendly = `Host tidak dapat dijangkau: ${config.host} - periksa jaringan`;
    }
    return { success: false, error: friendly };
  } finally {
    if (conn) {
      try { conn.close(); } catch { /* ignore */ }
    }
  }
}

async function testConnection(config: RouterConfig): Promise<{ success: boolean; identity?: string; error?: string }> {
  const result = await executeCommand(config, "/system/identity/print");
  if (result.success && result.data && result.data.length > 0) {
    return { success: true, identity: result.data[0].name ?? "unknown" };
  }
  return { success: false, error: result.error ?? "Connection failed" };
}
