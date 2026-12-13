/* 零第三方依赖的 RFC 6455 本机回环 WebSocket 服务端：
 * 仅用于 127.0.0.1 本机桥与浏览器活画布之间的双向实时事件通信。 */
import crypto from "node:crypto";
import { EventEmitter } from "node:events";

const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

function encodeFrame(opcode, payloadBuffer) {
  const len = payloadBuffer.length;
  let header;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuffer]);
}

export class LocalWsConnection extends EventEmitter {
  constructor(socket, req) {
    super();
    this.socket = socket;
    this.req = req;
    this.closed = false;
    this.buffer = Buffer.alloc(0);

    socket.on("data", (chunk) => this.#onData(chunk));
    socket.on("close", () => this.#cleanup());
    socket.on("error", () => this.#cleanup());
  }

  sendJson(payload) {
    if (this.closed || this.socket.destroyed) return false;
    try {
      const buf = Buffer.from(JSON.stringify(payload), "utf8");
      this.socket.write(encodeFrame(0x1, buf));
      return true;
    } catch {
      return false;
    }
  }

  ping() {
    if (this.closed || this.socket.destroyed) return;
    try {
      this.socket.write(encodeFrame(0x9, Buffer.alloc(0)));
    } catch {
      // 忽略断开中的 socket
    }
  }

  close(code = 1000) {
    if (this.closed) return;
    this.closed = true;
    try {
      const buf = Buffer.alloc(2);
      buf.writeUInt16BE(code, 0);
      this.socket.write(encodeFrame(0x8, buf));
      this.socket.end();
    } catch {
      // 忽略关闭异常
    }
    this.emit("close");
  }

  #cleanup() {
    if (this.closed) return;
    this.closed = true;
    this.emit("close");
  }

  #onData(chunk) {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 2) {
      const first = this.buffer[0];
      const second = this.buffer[1];
      const opcode = first & 0x0f;
      const masked = (second & 0x80) !== 0;
      let payloadLen = second & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buffer.length < 4) return;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) return;
        payloadLen = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (this.buffer.length < offset + maskLen + payloadLen) return;

      const maskKey = masked ? this.buffer.subarray(offset, offset + 4) : null;
      const rawPayload = Buffer.from(this.buffer.subarray(offset + maskLen, offset + maskLen + payloadLen));
      this.buffer = this.buffer.subarray(offset + maskLen + payloadLen);

      if (maskKey) {
        for (let i = 0; i < rawPayload.length; i += 1) {
          rawPayload[i] ^= maskKey[i & 3];
        }
      }

      if (opcode === 0x8) {
        this.close(1000);
        return;
      }
      if (opcode === 0x9) {
        if (!this.closed && !this.socket.destroyed) this.socket.write(encodeFrame(0xa, rawPayload));
        continue;
      }
      if (opcode === 0x1) {
        const text = rawPayload.toString("utf8");
        try {
          this.emit("message", JSON.parse(text));
        } catch {
          this.emit("text", text);
        }
      }
    }
  }
}

export function acceptWebSocketUpgrade(req, socket) {
  const key = req.headers["sec-websocket-key"];
  if (!key) {
    socket.write("HTTP/1.1 400 Bad Request\r\n\r\n");
    socket.destroy();
    return null;
  }
  const accept = crypto.createHash("sha1").update(`${key}${WS_GUID}`).digest("base64");
  const protocolHeader = req.headers["sec-websocket-protocol"];
  const chosenProtocol = protocolHeader ? String(protocolHeader).split(",")[0].trim() : "";
  const lines = [
    "HTTP/1.1 101 Switching Protocols",
    "Upgrade: websocket",
    "Connection: Upgrade",
    `Sec-WebSocket-Accept: ${accept}`
  ];
  if (chosenProtocol) lines.push(`Sec-WebSocket-Protocol: ${chosenProtocol}`);
  socket.write(`${lines.join("\r\n")}\r\n\r\n`);
  return new LocalWsConnection(socket, req);
}
