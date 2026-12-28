# Changes

The version is in `concur/package.blood`. `concur.terminal` always has the same one.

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
