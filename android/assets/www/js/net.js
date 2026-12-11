// Realtime room channel over free public MQTT brokers (WSS, no account).
const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt'
];

export class RoomNet {
  constructor(topic, { onMessage, onStatus }) {
    this.topic = topic;
    this.onMessage = onMessage;
    this.onStatus = onStatus || (() => {});
    this.client = null;
    this.connected = false;
    this.closed = false;
    this._retry = null;
    this._subscribed = false;
  }

  async connect() {
    let lastErr = null;
    for (const url of BROKERS) {
      if (this.closed) throw new Error('closed');
      try {
        await this._open(url);
        return url;
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error('no-broker');
  }

  _open(url) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const client = mqtt.connect(url, {
        clientId: 'hgm_' + Math.random().toString(16).slice(2, 10),
        clean: true,
        reconnectPeriod: 0,
        connectTimeout: 9000,
        keepalive: 25
      });
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { client.end(true); } catch (e) {}
        reject(new Error('timeout'));
      }, 11000);

      client.on('connect', () => {
        clearTimeout(timer);
        if (settled) return;
        settled = true;
        this.client = client;
        this.connected = true;
        this._wire(url);
        resolve(url);
      });
      client.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { client.end(true); } catch (e) {}
        reject(err);
      });
    });
  }

  _wire(url) {
    const c = this.client;
    c.subscribe(this.topic, { qos: 0 }, () => {
      this._subscribed = true;
      this.onStatus('online');
    });
    c.on('message', (t, payload) => {
      if (t !== this.topic) return;
      const raw = payload.toString();
      if (!raw) { this.onMessage({ k: 'closed' }); return; }
      let msg;
      try { msg = JSON.parse(raw); } catch (e) { return; }
      if (msg && typeof msg === 'object') this.onMessage(msg);
    });
    c.on('close', () => {
      this.connected = false;
      this.onStatus('offline');
      this._scheduleReconnect();
    });
    c.on('error', () => {});
  }

  _scheduleReconnect() {
    if (this.closed || this._retry) return;
    this._retry = setTimeout(async () => {
      this._retry = null;
      if (this.closed) return;
      try {
        await this.connect();
      } catch (e) {
        this._scheduleReconnect();
      }
    }, 2000);
  }

  publish(obj, retain = false) {
    if (!this.client || !this.connected) return false;
    try {
      this.client.publish(this.topic, JSON.stringify(obj), { qos: 0, retain });
      return true;
    } catch (e) {
      return false;
    }
  }

  close(clearRetained = false) {
    if (clearRetained && this.client && this.connected) {
      try { this.client.publish(this.topic, '', { qos: 0, retain: true }); } catch (e) {}
    }
    this.closed = true;
    if (this._retry) { clearTimeout(this._retry); this._retry = null; }
    try { if (this.client) this.client.end(true); } catch (e) {}
    this.connected = false;
  }
}

export function roomTopic(id) {
  return 'hgm/v2/' + String(id).replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newRoomId() {
  const part = (n) => Array.from({ length: n }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
  return part(4) + '-' + part(4);
}
export function normalizeCode(raw) {
  const clean = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length !== 8) return null;
  return clean.slice(0, 4) + '-' + clean.slice(4);
}
