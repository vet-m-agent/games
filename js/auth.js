// Supabase auth + data (REST only, no SDK).
const SB = 'https://sjcablhijknhfzocalbl.supabase.co';
const KEY = 'sb_publishable_tOuRP8_gxFf1zTzBpmBKyg_z_6kr3FW';
const SKEY = 'hgm.session';

function load() {
  try { return JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { return null; }
}
function save(s) {
  if (s) localStorage.setItem(SKEY, JSON.stringify(s));
  else localStorage.removeItem(SKEY);
}

export const auth = {
  session: load(),

  get user() { return this.session && this.session.user ? this.session.user : null; },
  get token() { return this.session ? this.session.access_token : null; },

  _set(data) {
    const s = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Date.now() + (data.expires_in || 3600) * 1000,
      user: { id: data.user.id, email: data.user.email }
    };
    this.session = s;
    save(s);
    return s;
  },

  async signup(email, password, displayName) {
    const r = await fetch(SB + '/auth/v1/signup', {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, data: { display_name: displayName } })
    });
    const d = await r.json();
    if (!r.ok) throw new Error(friendly(d));
    if (!d.access_token) throw new Error('اتعمل الحساب، بس محتاج تأكيد الإيميل. جرب تسجل دخول.');
    this._set(d);
    this.user.display_name = displayName;
    save(this.session);
    return this.session;
  },

  async login(email, password) {
    const r = await fetch(SB + '/auth/v1/token?grant_type=password', {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const d = await r.json();
    if (!r.ok) throw new Error(friendly(d));
    this._set(d);
    await this.loadProfile();
    return this.session;
  },

  async refresh() {
    if (!this.session || !this.session.refresh_token) return false;
    const r = await fetch(SB + '/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: this.session.refresh_token })
    });
    if (!r.ok) { this.logout(); return false; }
    const d = await r.json();
    this._set(d);
    return true;
  },

  logout() {
    if (this.session && this.session.access_token) {
      fetch(SB + '/auth/v1/logout', { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + this.session.access_token } }).catch(() => {});
    }
    this.session = null;
    save(null);
  },

  async api(path, opts = {}) {
    if (this.session && this.session.expires_at && Date.now() > this.session.expires_at - 60000) {
      await this.refresh();
    }
    const headers = Object.assign({
      apikey: KEY,
      Authorization: 'Bearer ' + (this.token || KEY),
      'Content-Type': 'application/json'
    }, opts.headers || {});
    const r = await fetch(SB + path, Object.assign({}, opts, { headers }));
    const text = await r.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { data = text; }
    if (!r.ok) throw new Error(friendly(data));
    return data;
  },

  async loadProfile() {
    if (!this.user) return null;
    const rows = await this.api('/rest/v1/profiles?select=display_name&id=eq.' + this.user.id);
    if (rows && rows.length) {
      this.user.display_name = rows[0].display_name;
      save(this.session);
    }
    return this.user;
  },

  async rename(name) {
    await this.api('/rest/v1/profiles?id=eq.' + this.user.id, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ display_name: name })
    });
    this.user.display_name = name;
    save(this.session);
  },

  async findPlayer(email) {
    const rows = await this.api('/rest/v1/rpc/find_player', {
      method: 'POST',
      body: JSON.stringify({ p_email: email })
    });
    return rows && rows.length ? rows[0] : null;
  },

  async friends() {
    const rows = await this.api('/rest/v1/friendships?select=id,requester,addressee,status&order=created_at.desc');
    const ids = [];
    rows.forEach((f) => { ids.push(f.requester, f.addressee); });
    const uniq = [...new Set(ids)].filter((i) => i !== this.user.id);
    let names = {};
    if (uniq.length) {
      const ps = await this.api('/rest/v1/profiles?select=id,display_name&id=in.(' + uniq.join(',') + ')');
      ps.forEach((p) => { names[p.id] = p.display_name; });
    }
    return rows.map((f) => ({
      id: f.id,
      status: f.status,
      incoming: f.addressee === this.user.id,
      other: f.requester === this.user.id ? f.addressee : f.requester,
      name: names[f.requester === this.user.id ? f.addressee : f.requester] || 'لاعب'
    }));
  },

  async addFriend(otherId) {
    await this.api('/rest/v1/friendships', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ requester: this.user.id, addressee: otherId, status: 'pending' })
    });
  },

  async acceptFriend(id) {
    await this.api('/rest/v1/friendships?id=eq.' + id, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ status: 'accepted' })
    });
  },

  async removeFriend(id) {
    await this.api('/rest/v1/friendships?id=eq.' + id, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  },

  async history(limit = 30) {
    const rows = await this.api('/rest/v1/matches?select=id,game,player_a,player_b,winner,created_at&order=created_at.desc&limit=' + limit);
    const ids = [];
    rows.forEach((m) => { ids.push(m.player_a); if (m.player_b) ids.push(m.player_b); });
    const uniq = [...new Set(ids)].filter(Boolean);
    let names = {};
    if (uniq.length) {
      const ps = await this.api('/rest/v1/profiles?select=id,display_name&id=in.(' + uniq.join(',') + ')');
      ps.forEach((p) => { names[p.id] = p.display_name; });
    }
    return rows.map((m) => ({
      id: m.id,
      game: m.game,
      when: m.created_at,
      me: m.player_a === this.user.id ? m.player_a : m.player_b,
      opponent: names[m.player_a === this.user.id ? m.player_b : m.player_a] || '—',
      won: m.winner ? m.winner === this.user.id : null
    }));
  },

  async saveMatch(game, playerA, playerB, winner) {
    await this.api('/rest/v1/matches', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ game, player_a: playerA, player_b: playerB, winner })
    });
  }
};

function friendly(d) {
  const msg = (d && (d.msg || d.message || d.error_description || d.error)) || 'حصل خطأ';
  const s = String(msg);
  if (/Invalid login credentials/i.test(s)) return 'الإيميل أو الباسورد غلط';
  if (/already registered|already exists/i.test(s)) return 'الإيميل ده متسجل قبل كده';
  if (/Password should be/i.test(s)) return 'الباسورد لازم ٦ حروف على الأقل';
  if (/invalid.*email|email.*invalid/i.test(s)) return 'الإيميل مش صح';
  if (/rate limit|too many/i.test(s)) return 'محاولات كتير، استنى شوية';
  return s;
}
