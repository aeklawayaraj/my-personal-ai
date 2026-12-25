// Each phrase maps to one action. Keep unrecognized clauses intact for the model.
const keys = {
  "new tab": "primary+t",
  "open a new tab": "primary+t",
  "open new tab": "primary+t",
  "next tab": "ctrl+tab",
  "previous tab": "ctrl+shift+tab",
  "last tab": "primary+9",
  "reopen closed tab": "primary+shift+t",
  "reopen the last tab": "primary+shift+t",
  "address bar": "primary+l",
  "select the address bar": "primary+l",
  "focus the address bar": "primary+l",
  "find on page": "primary+f",
  "find on this page": "primary+f",
  "zoom in": "primary+=",
  "zoom out": "primary+-",
  "reset zoom": "primary+0",
  "actual size": "primary+0",
  "page down": "pagedown",
  "page up": "pageup",
  "select all": "primary+a",
  "copy selection": "primary+c",
  "copy the selection": "primary+c",
  "copy selected text": "primary+c",
  "bold the selection": "primary+b",
  "bold selected text": "primary+b",
  "italicize the selection": "primary+i",
  "italicize selected text": "primary+i",
  "underline the selection": "primary+u",
  "underline selected text": "primary+u",
  "close tab": "primary+w",
  "close this tab": "primary+w",
  "close the tab": "primary+w",
  "close current tab": "primary+w",
  "new window": "primary+n",
  "open new window": "primary+n",
  "open a new window": "primary+n",
  "new incognito window": "primary+shift+n",
  "incognito window": "primary+shift+n",
  "private window": "primary+shift+n",
  "open incognito": "primary+shift+n",
  refresh: "primary+r",
  reload: "primary+r",
  "refresh page": "primary+r",
  "reload page": "primary+r",
  "hard refresh": "primary+shift+r",
  "hard reload": "primary+shift+r",
  fullscreen: "f11",
  "full screen": "f11",
  "toggle fullscreen": "f11",
  "toggle full screen": "f11",
  "exit fullscreen": "f11",
  "exit full screen": "f11",
  undo: "primary+z",
  copy: "primary+c",
  "copy that": "primary+c",
  paste: "primary+v",
  cut: "primary+x",
  save: "primary+s",
  "save file": "primary+s",
  print: "primary+p",
  "print page": "primary+p",
  history: "primary+h",
  "open history": "primary+h",
  "browser history": "primary+h",
  "bookmark page": "primary+d",
  "bookmark this page": "primary+d",
  "open bookmarks": "primary+shift+o",
  "dev tools": "f12",
  devtools: "f12",
  rename: "f2",
  "rename file": "f2",
  "press escape": "escape",
  "press enter": "enter",
  "hit enter": "enter",
  "press space": "space",
};
const platformKeys = {
  "close window": ["primary+w", "alt+f4"],
  "close this window": ["primary+w", "alt+f4"],
  "close the window": ["primary+w", "alt+f4"],
  "close current window": ["primary+w", "alt+f4"],
  "close app": ["primary+q", "alt+f4"],
  "close this app": ["primary+q", "alt+f4"],
  "close the app": ["primary+q", "alt+f4"],
  redo: ["primary+shift+z", "primary+y"],
  "task manager": [null, "ctrl+shift+escape"],
  "open task manager": [null, "ctrl+shift+escape"],
  "file explorer": [null, "meta+e"],
  "open explorer": [null, "meta+e"],
  "emoji picker": [null, "meta+."],
  "clipboard history": [null, "meta+v"],
  "task view": [null, "meta+tab"],
  "virtual desktops": [null, "meta+tab"],
  "new virtual desktop": [null, "ctrl+meta+d"],
  "new desktop": [null, "ctrl+meta+d"],
  "close virtual desktop": [null, "ctrl+meta+f4"],
  "close desktop": [null, "ctrl+meta+f4"],
  "screenshot tool": [null, "meta+shift+s"],
};
const minimizePhrases = new Set([
  "minimize",
  "minimise",
  "minimize window",
  "minimise window",
  "minimize this window",
  "minimise this window",
  "minimize the window",
  "minimise the window",
  "minimize app",
  "minimise app",
  "minimize this app",
  "minimise this app",
  "minimize tab",
  "minimise tab",
  "minimize this tab",
  "minimise this tab",
  "minimize the tab",
  "minimise the tab",
]);
const navigation = {
  "go back": ["primary+[", "alt+left"],
  "go forward": ["primary+]", "alt+right"],
  "switch apps": ["primary+tab", "alt+tab"],
  "scroll to the top": ["primary+up", "ctrl+home"],
  "scroll to the bottom": ["primary+down", "ctrl+end"],
  "start of line": ["primary+left", "home"],
  "end of line": ["primary+right", "end"],
  "select to the start of the line": ["primary+shift+left", "shift+home"],
  "select to the end of the line": ["primary+shift+right", "shift+end"],
  "select previous word": ["alt+shift+left", "ctrl+shift+left"],
  "select next word": ["alt+shift+right", "ctrl+shift+right"],
};
const press = (text) => ({ action: "press", text });
function shortcut(text, platform) {
  if (minimizePhrases.has(text)) return { action: "minimize" };
  if (Object.hasOwn(platformKeys, text)) {
    const chord = platformKeys[text][platform === "darwin" ? 0 : 1];
    if (chord) return press(chord);
  }
  if (Object.hasOwn(navigation, text))
    return press(navigation[text][platform === "darwin" ? 0 : 1]);
  if (Object.hasOwn(keys, text)) return press(keys[text]);
  const relative =
    /^(?:go|switch) to (?:the )?((?:next|previous|last) tab)$/.exec(text);
  if (relative) return press(keys[relative[1]]);
  const tab = /^(?:go to |switch to )?tab ([1-9])$/.exec(text);
  if (tab) return press("primary+" + tab[1]);
  const arrow = /^press (?:the )?(left|right|up|down) arrow(?: key)?$/.exec(
    text,
  );
  if (arrow) return press(arrow[1]);
  const scroll =
    /^scroll (up|down)(?: (a (?:little(?: bit)?|bit)(?: more)?|more|again|\d+))?$/.exec(
      text,
    );
  if (scroll) {
    const [, direction, amount] = scroll;
    const dy = amount?.startsWith("a ")
      ? 200
      : !amount || amount === "more" || amount === "again"
        ? 600
        : Number(amount);
    return { action: "scroll", dy: direction === "up" ? -dy : dy };
  }
  if (/^(?:right|double)[ -]click$/.test(text))
    return {
      action: text.startsWith("right") ? "right_click" : "double_click",
    };
  if (/^(?:take a |copy a )?screenshot$/.test(text))
    return { action: "copy_region", x: 0, y: 0, w: 1000, h: 1000 };
}
module.exports = { shortcut };
