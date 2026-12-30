# Changes

The version is in `concur/package.blood`. `concur.terminal` always has the same one.

## 0.1.10

- **Blood 0.0.28:** this is the version that Concur is tested with now. Concur itself needed no changes. For your own code, see `blood guide upgrading`.
- **After a crash:** since Blood 0.0.27, a WebAssembly module that has crashed does nothing more. All apps that came from the same `load` stop with the one that crashed; `load` the file again to start over. `unmount` still takes them off the page. Without this version it throws then, and leaves them there.

## 0.1.9

- **Test browser:** in Chromium, a page that asks "Leave site?" is left, as in Firefox. Before, the test waited for ever. Other dialogs (`alert`, `confirm`, `prompt`) are dismissed.

## 0.1.8

- **Views that count while they draw:** an event reaches its handler also if the look of an element depends on what the view did while it drew an earlier one, such as `if is_first { d.class("first") }` with `is_first = false` inside an element before it. Before, such an element lost every other event: of what somebody typed there, only half arrived.

## 0.1.7

- **Rows above a field:** rows made with `memo` stay when a key is pressed below them that no handler takes, such as a letter in a field that only listens for Enter. Before, Concur forgot what was in these rows, and the next event in one of them stopped the app.

## 0.1.6

- **Blood 0.0.26:** this is the version that Concur is tested with now. Its `blood check` refuses older versions of Concur, because of `ui.tea`.
- **`ui.tea`:** a message can't contain something that is only borrowed from the state, because `update` changes that state. It was never safe, and `ui.tea_beside` never allowed it. If Blood refuses your message type, clone what you put in it.

## 0.1.5

- **Requests beside a view:** `ui.tea_beside(model, view, beside, update)` is `tea` with requests, timers and shortcuts that go on while messages come and go. In `ui.tea` each message starts the view over: a request in it that wasn't done yet is cancelled and sent again, and what it orders may then arrive twice. If your app sends anything from inside a `tea` view, move it beside the view.
- **In a browser:** when an effect or `autofocus` puts the focus somewhere, `on_focus` there and `on_blur` where it was now reach the app. They were lost before.
- **In a browser:** `ui.tell("focus", …)` no longer selects what is in the field, as before 0.1.4. An app that opens a field with the first key somebody typed lost that key with the second one. If the field was empty and the app fills it afterwards, the new text is still selected.

## 0.1.4

- **In a browser:** whoever comes into a field with Tab has its text selected, so that typing replaces it. That now stays so when the app changes the text right after, such as when a server's answer fills it in. Before, what was typed was added to the new text: 3 became 13.
- **In a browser:** `ui.tell("focus", …)` selects the text of an `input`, too, as Tab does.

## 0.1.3

- **Requests:** `ui.request` sends any kind of request with headers and a body, and finishes with the server's reply, whatever its status is. `ui.fetch` stays for simply getting something.
- **Addresses with a path:** `ui.path`, `ui.path_change`, `ui.visit` and `ui.visit_instead` are for pages such as `/orders/12?page=2`. While an app waits for `path_change`, links to its own pages don't load the page anew, and Back and Forward work. The server has to answer all these addresses with the app's page.
- **Shortcuts:** `ui.shortcut(["Mod+k", "?"])` finishes when one of them is pressed anywhere on the page. `Mod` is ⌘ on a Mac and Ctrl elsewhere. A field keeps its letters, and of several widgets the one that asked last gets the key.
- **In a browser:** an effect that has answered is stopped. Before, `keys_held` and `window_size` left something behind after each answer, which slowed the page down and went on holding back keys.
- **In a terminal:** the screen follows the focus to something empty, such as an empty cell, again. Since 0.1.2 it stopped one line short.
- Addresses and shortcuts work in the terminal, too. A request goes to the program that runs the screen, as other effects do.

## 0.1.2

- **Long lists of `memo` rows:** a list in another order is shown without running the views of all its rows again, two rows that change places cost less, and a long list that is gone no longer slows down later events.
- **In a browser:** a click far down a long list finds its place faster. `load` in `concur.js` also takes an app that is there already, as an object with its exports.
- **Terminal:** a box with `position: fixed` that is taller than the screen now scrolls: with the wheel, with Page Up, Page Down, Home and End, and with `screen.scroll`. Its border stays, with a scroll bar in it. Give its last part `position: sticky; bottom: 0`, and that stays in sight too, such as the buttons of a menu. Before, such a box only showed the part around the focus.
- **Terminal:** what is next to a button with `padding` is on the same line as the button's text, as in a browser, and no longer at its top. `vertical-align: middle` puts the cells of a table in the middle.
- **Terminal:** a click gives the focus without scrolling, so what was clicked stays under the mouse.
- **The book:** turn on editing at the top, and you can change most of the code on the page and run it. The Blood compiler works in your browser.

## 0.1.1

- **Terminal:** a closed `details` shows only its `summary`, with ▸ before it. A click, Enter or the space key opens and closes it, and the app gets `toggle`. Before, everything in it was shown, and the summary submitted the form around it.
- **Tests and style sheets:** a value in a selector can be in quotes, as in a browser: `[name="qty"]`. Before, that found nothing.
- **Tests:** looking for a text with letters such as `ö` no longer stops the test when there is no such text on the page.

## 0.1.0

The first version, with everything before this list was started.
