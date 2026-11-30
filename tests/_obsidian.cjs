'use strict';
/* A recording stand-in for `obsidian` in the React tests: Obsidian's DOM
   helpers on every element, and Notice / Menu / setIcon that note what they
   were asked to do (global.__obsidian). Not a test file itself. */
const rec = globalThis.__obsidian = globalThis.__obsidian || { notices: [], menus: [], icons: [] };

const proto = globalThis.Node && globalThis.Node.prototype;
if (proto && !proto.createEl) {
  proto.createEl = function (tag, o = {}) {
    const el = this.ownerDocument ? this.ownerDocument.createElement(tag) : document.createElement(tag);
    if (o.cls) el.className = Array.isArray(o.cls) ? o.cls.filter(Boolean).join(' ') : o.cls;
    if (o.text != null) el.textContent = o.text;
    if (o.attr) for (const k of Object.keys(o.attr)) el.setAttribute(k, o.attr[k]);
    this.appendChild(el);
    return el;
  };
  proto.createDiv = function (o) { return this.createEl('div', typeof o === 'string' ? { cls: o } : o); };
  const el = globalThis.HTMLElement.prototype;
  el.empty = function () { while (this.firstChild) this.removeChild(this.firstChild); };
  el.addClass = function (...c) { this.classList.add(...c); };
  el.removeClass = function (...c) { this.classList.remove(...c); };
  el.toggleClass = function (c, on) { this.classList.toggle(c, on); };
}

class Notice {
  constructor(msg, ms) { this.msg = typeof msg === 'string' ? msg : msg.textContent; this.body = msg; this.ms = ms; this.hidden = false; rec.notices.push(this); }
  hide() { this.hidden = true; }
}
class Menu {
  constructor() { this.items = []; }
  addSeparator() { return this; }
  addItem(fn) {
    const it = { title: '', disabled: false, cb: null };
    const api = { setTitle: t => { it.title = t; return api; }, setIcon: () => api, setDisabled: d => { it.disabled = d; return api; }, onClick: cb => { it.cb = cb; return api; } };
    fn(api); this.items.push(it); return this;
  }
  showAtMouseEvent() { rec.menus.push(this); }
}
function setIcon(el, name) {
  rec.icons.push(name);
  const svg = el.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', `svg-icon lucide-${name}`);
  el.appendChild(svg);
}
class ItemView {
  constructor(leaf) { this.leaf = leaf; this.app = leaf.app; this.contentEl = leaf.contentEl; this.refs = []; }
  registerEvent(ref) { this.refs.push(ref); return ref; }
}
const Platform = { isMobile: false, isPhone: false };

module.exports = { Notice, Menu, setIcon, ItemView, Platform, Plugin: class Plugin {}, PluginSettingTab: class PluginSettingTab {}, Setting: class Setting {}, normalizePath: p => p };
