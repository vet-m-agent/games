// Voice chat: WebRTC audio, free STUN (Google) + free public TURN (Open Relay Project).
const ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'turn:global.relay.metered.ca:80', username: '13e46f7bac7fb7a2c09ab4af', credential: '5eaNwgpSIOgg6NXH' },
  { urls: 'turn:global.relay.metered.ca:80?transport=tcp', username: '13e46f7bac7fb7a2c09ab4af', credential: '5eaNwgpSIOgg6NXH' },
  { urls: 'turn:global.relay.metered.ca:443', username: '13e46f7bac7fb7a2c09ab4af', credential: '5eaNwgpSIOgg6NXH' },
  { urls: 'turns:global.relay.metered.ca:443?transport=tcp', username: '13e46f7bac7fb7a2c09ab4af', credential: '5eaNwgpSIOgg6NXH' }
];

export class Voice {
  constructor({ send, isOfferer, onState }) {
    this.send = send;
    this.isOfferer = isOfferer;
    this.onState = onState || (() => {});
    this.pc = null;
    this.local = null;
    this.remoteStream = null;
    this.audioEl = null;
    this.micOn = false;
    this.pendingIce = [];
    this.ctx = null;
    this.analyser = null;
    this.raf = null;
    this.level = 0;
    this.remoteLevel = 0;
    this.peerReady = false;
  }

  _ensureAudioEl() {
    if (!this.audioEl) {
      this.audioEl = document.createElement('audio');
      this.audioEl.autoplay = true;
      this.audioEl.playsInline = true;
      this.audioEl.setAttribute('playsinline', '');
      document.body.appendChild(this.audioEl);
    }
    return this.audioEl;
  }

  async enableMic() {
    if (this.micOn) return true;
    let stream;
    try { if (window.HengmaNative && window.HengmaNative.voiceOn) window.HengmaNative.voiceOn(); } catch (e) {}
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    } catch (e) {
      try { if (window.HengmaNative && window.HengmaNative.voiceOff) window.HengmaNative.voiceOff(); } catch (e2) {}
      this.onState({ error: 'المايك مش متاح. لازم تسمح للموقع يستخدم المايك.' });
      return false;
    }
    this.local = stream;
    this.micOn = true;
    this._ensurePc();
    stream.getTracks().forEach((t) => this.pc.addTrack(t, stream));
    this._meter(stream);
    if (this.isOfferer) {
      await this._offer();
    } else {
      this.send({ k: 'rtc', type: 'hello' });
    }
    this.onState({ micOn: true });
    return true;
  }

  disableMic() {
    try { if (window.HengmaNative && window.HengmaNative.voiceOff) window.HengmaNative.voiceOff(); } catch (e) {}
    this.micOn = false;
    if (this.local) this.local.getTracks().forEach((t) => t.stop());
    this.local = null;
    this.send({ k: 'rtc', type: 'bye' });
    this._teardown();
    this.onState({ micOn: false });
  }

  _teardown() {
    if (this.pc) {
      try { this.pc.close(); } catch (e) {}
      this.pc = null;
    }
    this.pendingIce = [];
    this.peerReady = false;
    this.remoteLevel = 0;
    this.stopMeter();
  }

  _ensurePc() {
    if (this.pc) return this.pc;
    const pc = new RTCPeerConnection({ iceServers: ICE, iceCandidatePoolSize: 2 });
    pc.onicecandidate = (e) => {
      if (e.candidate) this.send({ k: 'rtc', type: 'ice', candidate: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => {
      this.remoteStream = e.streams[0] || new MediaStream([e.track]);
      const a = this._ensureAudioEl();
      a.srcObject = this.remoteStream;
      a.play().catch(() => {});
      this._meterRemote(this.remoteStream);
      this.onState({ remote: true });
    };
    pc.onconnectionstatechange = () => {
      this.onState({ connection: pc.connectionState });
    };
    this.pc = pc;
    return pc;
  }

  async _offer() {
    const pc = this._ensurePc();
    if (pc.signalingState !== 'stable') return;
    if (this.isOfferer === false) return;
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.send({ k: 'rtc', type: 'offer', sdp: pc.localDescription });
  }

  async handle(msg) {
    if (!msg || msg.k !== 'rtc') return;
    if (msg.type === 'hello') {
      // peer wants audio; only the offerer answers with an offer
      if (this.isOfferer) {
        this.peerReady = true;
        await this._offer();
      }
      return;
    }
    if (msg.type === 'offer') {
      const pc = this._ensurePc();
      await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      if (this.local) this.local.getTracks().forEach((t) => { if (!pc.getSenders().some((s) => s.track === t)) pc.addTrack(t, this.local); });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.send({ k: 'rtc', type: 'answer', sdp: pc.localDescription });
      for (const c of this.pendingIce) { try { await pc.addIceCandidate(c); } catch (e) {} }
      this.pendingIce = [];
      return;
    }
    if (msg.type === 'answer') {
      const pc = this.pc;
      if (!pc) return;
      await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
      for (const c of this.pendingIce) { try { await pc.addIceCandidate(c); } catch (e) {} }
      this.pendingIce = [];
      return;
    }
    if (msg.type === 'ice') {
      const pc = this.pc;
      if (!pc || !pc.remoteDescription) { this.pendingIce.push(msg.candidate); return; }
      try { await pc.addIceCandidate(msg.candidate); } catch (e) {}
      return;
    }
    if (msg.type === 'bye') {
      this.onState({ remote: false, connection: 'closed' });
      this._teardown();
      return;
    }
  }

  _meter(stream) {
    try {
      this.ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
      const src = this.ctx.createMediaStreamSource(stream);
      const an = this.ctx.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let peak = 0;
        for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128));
        this.level = peak;
        this.onState({ level: peak });
        this.raf = requestAnimationFrame(tick);
      };
      tick();
    } catch (e) {}
  }

  _meterRemote(stream) {
    try {
      const ctx = this.ctx || new (window.AudioContext || window.webkitAudioContext)();
      this.ctx = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      const buf = new Uint8Array(an.frequencyBinCount);
      const tick = () => {
        an.getByteTimeDomainData(buf);
        let peak = 0;
        for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128));
        this.remoteLevel = peak;
        this.onState({ remoteLevel: peak });
        requestAnimationFrame(tick);
      };
      tick();
    } catch (e) {}
  }

  stopMeter() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  }
}
