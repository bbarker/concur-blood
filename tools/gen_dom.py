#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at https://mozilla.org/MPL/2.0/.

"""Writes concur/dom.blood: one function per HTML element, attribute and event.

Run `python3 tools/gen_dom.py` after changing the lists here."""
from pathlib import Path

HTML = """a abbr address article aside audio b blockquote body br button canvas caption cite code col
colgroup dd details dfn dialog div dl dt em embed fieldset figcaption figure footer form h1 h2 h3 h4
h5 h6 header hr i iframe img input ins kbd label legend li link main map mark menu menuitem meter nav
noscript object ol optgroup option output p param picture pre progress q rp rt ruby s samp section
select small source span strong style sub summary sup table tbody td textarea tfoot th thead time tr
track u ul var video wbr""".split()

SVG = """svg animate circle clipPath defs desc ellipse filter foreignObject g image line
linearGradient marker mask metadata path pattern polygon polyline radialGradient rect stop symbol
text textPath title tspan use view""".split()

# Attributes with a function of their own: (attribute, function, doc).
ATTRS = [
    ("class", "class", "The element's classes, separated by spaces."),
    ("id", "id", "The element's id."),
    ("style", "style", "Inline styles, as CSS text."),
    ("title", "title", "The text shown when the pointer rests on the element."),
    ("href", "href", "Where a link goes."),
    ("src", "src", "Where the content comes from."),
    ("alt", "alt", "What an image shows, in words."),
    ("name", "name", "The name of a form field."),
    ("type", "kind", "The `type` attribute: what kind of input or button this is."),
    ("placeholder", "placeholder", "The hint in an empty field."),
    ("for", "html_for", "The id of the field this label is for."),
    ("role", "role", "The element's role for assistive technology."),
    ("width", "width", "The width, in pixels."),
    ("height", "height", "The height, in pixels."),
    ("min", "min", "The smallest value allowed."),
    ("max", "max", "The largest value allowed."),
    ("step", "step_size", "The `step` attribute: how far apart allowed values are."),
    ("tabindex", "tab_index", "The element's place in the tab order."),
    ("target", "target", "Where to open a link."),
    ("rel", "rel", "How a link's target relates to this page."),
]
FLAGS = [
    ("disabled", "disabled", "Whether the element is switched off."),
    ("autofocus", "autofocus", "Whether the field takes the focus when it appears."),
    ("hidden", "hidden", "Whether the element is hidden."),
    ("readonly", "read_only", "Whether the field can only be read."),
    ("required", "required", "Whether the field must be filled in."),
    ("open", "open", "Whether a `details` element shows its contents."),
    ("contenteditable", "content_editable", "Whether the element's text can be edited in place."),
]
OTHER_ATTRS = """aria-hidden aria-label aria-live aria-checked aria-selected aria-expanded action
method rows cols colspan rowspan maxlength lang dir draggable spellcheck autocomplete datetime pattern
size wrap viewBox d fill stroke stroke-width cx cy r rx ry x y x1 y1 x2 y2 points transform opacity
xmlns preserveAspectRatio text-anchor font-size offset stop-color""".split()
PROPS = ["value", "checked", "selected", "indeterminate", "muted"]

# Events: (DOM event, function, doc, closure type, argument passed).
EVENTS = [
    ("click", "click", "clicked"),
    ("dblclick", "double_click", "double-clicked"),
    ("focus", "focus", "given the focus"),
    ("blur", "blur", "left by the focus"),
    ("submit", "submit", "submitted; the page is not reloaded"),
    ("mousedown", "mouse_down", "pressed with the mouse"),
    ("mouseup", "mouse_up", "released by the mouse"),
    ("mouseover", "mouse_over", "entered by the pointer"),
    ("mouseout", "mouse_out", "left by the pointer"),
]
OTHER_EVENTS = """input change keydown keyup keypress mousemove pointerdown pointerup pointermove
pointercancel wheel scroll contextmenu touchstart touchend touchmove dragstart dragover dragend drop
paste copy cut load error toggle animationend transitionend""".split()

VOID = set("br hr col embed img input link param source track wbr".split())
KEYWORDS = {"use", "view", "in", "match", "type", "loop", "move", "for", "is", "fn"}
# These have a function of their own in widgets.blood, or would hide one.
SPECIAL = {"button", "text", "style", "title", "map", "filter", "object", "view", "use"}


def snake(name):
    out = ""
    for c in name:
        out += "_" + c.lower() if c.isupper() else c
    return out.replace("-", "_")


names = []
def atom(name):
    if name not in names:
        names.append(name)
    return names.index(name)


def element_fns(tag, fn, svg):
    n = atom(("svg:" if svg else "") + tag)
    what = f"`<{tag}>`" + (" (SVG)" if svg else "")
    if tag in VOID:
        body = "attributes"
    else:
        body = "contents"
    return f"""
/// An {what} element as a step: shows its {body} until one of them finishes.
pub fn Ui.{fn}<A: std.Clone + std.Storable>(mut ui: Ui, body: (mut Node<A>) -> ()) -> Option<A> {{ ui.element({n}, body) }}
/// An {what} element.
pub fn Node.{fn}<A: std.Storable>(mut n: Node<A>, body: (mut Node<A>) -> ()) {{ n.element({n}, body) }}
/// An {what} element around signals.
pub fn Sig.{fn}<A>(mut s: Sig, body: (mut Sig) -> A) -> A {{ s.element({n}, body) }}
"""


out = []
taken = {a[1] for a in ATTRS} | {f[1] for f in FLAGS}
for tag in HTML:
    n = atom(tag)
    fn = snake(tag)
    if fn in SPECIAL or fn in taken or fn in KEYWORDS:
        fn = "html_" + fn
    if tag == "button":
        fn = "button_with"
    out.append(element_fns(tag, fn, False))
for tag in SVG:
    fn = snake(tag)
    if tag != "svg":
        fn = "svg_" + fn
    out.append(element_fns(tag, fn, True))
for attr, fn, doc in ATTRS:
    out.append(f"""
/// {doc}
pub fn Node.{fn}<A: std.Storable>(mut n: Node<A>, value: str) {{ n.put_attr({atom(attr)}, value) }}
/// {doc}
pub fn Sig.{fn}(mut s: Sig, value: str) {{ s.ui.put_attr({atom(attr)}, value) }}
""")
for attr in OTHER_ATTRS:
    out.append(f"""
/// The `{attr}` attribute.
pub fn Node.{snake(attr)}<A: std.Storable>(mut n: Node<A>, value: str) {{ n.put_attr({atom(attr)}, value) }}
/// The `{attr}` attribute.
pub fn Sig.{snake(attr)}(mut s: Sig, value: str) {{ s.ui.put_attr({atom(attr)}, value) }}
""")
for attr, fn, doc in FLAGS:
    out.append(f"""
/// {doc}
pub fn Node.{fn}<A: std.Storable>(mut n: Node<A>, yes: bool) {{ if yes {{ n.put_attr({atom(attr)}, "") }} }}
/// {doc}
pub fn Sig.{fn}(mut s: Sig, yes: bool) {{ if yes {{ s.ui.put_attr({atom(attr)}, "") }} }}
""")
for event, fn, doc in EVENTS:
    flags = "F_PREVENT" if event == "submit" else "0"
    out.append(f"""
/// Finishes with `value` when the element is {doc}.
pub fn Node.on_{fn}<A: std.Storable>(mut n: Node<A>, value: () -> A) {{
    if n.ui.fires(n.won.is_some(), {atom(event)}, {flags}) {{ n.won = .Some(made_by(value)) }}
}}
""")
for a in OTHER_ATTRS + PROPS + OTHER_EVENTS:
    atom(a)

consts = "".join(
    f"const {prefix}_{snake(x).upper()}: u64 = {atom(x)}\n"
    for prefix, xs in (("P", ["value", "checked"]), ("E", ["input", "change", "keydown", "click"]),
                       ("T", ["button", "input", "span", "textarea"]))
    for x in xs
)

text = f"""// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Written by tools/gen_dom.py. Change that and run it again.
namespace concur

/// Every name the page knows from the start. A record holds a name's place in this list.
const NAMES: str = "{' '.join(names)}"

{consts}{''.join(out)}"""
Path(__file__).resolve().parent.parent.joinpath("concur/dom.blood").write_text(text)
print(len(names), "names")
