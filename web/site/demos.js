// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// The examples, in the order of `demos/demos.blood`.
const PS = "https://github.com/purescript-concur/purescript-concur-react/blob/master/examples/src/Test/";
const HS = "https://github.com/ajnsit/concur/blob/master/";

export const demos = [
  ["hello", "Hello World", "hello", `${PS}Hello.purs`, "A button that counts how often it was clicked."],
  ["counter", "Counter", "counter", `${PS}Counter.purs`, "Two counters side by side. Each writes its value to the console."],
  ["focus-count", "Count Focus", "focus_count", `${PS}FocusCount.purs`, "Counts how often the field was given the focus."],
  ["feet-to-inches", "Feet and inches", "feet_to_inches", `${PS}FeetToInches.purs`, "Two widgets that show the same length. Change either, and the other follows."],
  ["login", "Login", "login", `${PS}Login.purs`, "Steps one after another: log in, do something, log out, and from the start."],
  ["routing", "Routing", "routing", `${PS}Routing.purs`, "Pages chosen by what comes after # in the address."],
  ["tabs", "Tabs", "tabs", `${PS}Tabs.purs`, "The last tab keeps its count while the others are shown."],
  ["wire", "Wire", "wire", `${PS}Wire.purs`, "Counters that share their state through a wire."],
  ["interop", "JavaScript both ways", "interop", `${PS}JSInterface.purs`, "A JavaScript component in a widget, with a widget in the component."],
  ["keyboard", "Virtual keypad", "keyboard", `${PS}Keyboard.purs`, "Click “start listening”, then move with the arrow keys and choose with Enter."],
  ["signals", "Counting with signals", "signals", `${PS}Signals.purs`, "The number is shown above the buttons that change it."],
  ["edit-headings", "Editable tree", "edit_headings", `${PS}EditHeadings.purs`, "Headings that are renamed, added and deleted in place."],
  ["edit-headings-signals", "Editable tree with signals", "edit_headings_signals", `${PS}EditHeadingsSignals.purs`, "The same tree without any messages: every part always has a value."],
  ["todos", "To-do list with signals", "todos", `${PS}Todos.purs`, "It is kept in this browser. Double-click an item to change it."],
  ["calc", "Postfix calculator", "calc", `${PS}Calc.purs`, "Try 5 ⏎ 3 -. The buttons are shown in one place and handled in another."],
  ["ajax", "Ajax", "ajax", `${PS}Ajax.purs`, "Fetches posts from Reddit, if Reddit lets it."],
  ["color", "Colours", "color", `${PS}Color.purs`, "Finds the colour codes in a text."],
  ["timers", "Timers", "timers", `${PS}Timers.purs`, "Five timers that run side by side. Each takes three seconds or can be cancelled."],
  ["elm", "The Elm architecture", "elm", `${PS}TheElmArchitecture.purs`, "A state, messages and an update, as one loop."],
  ["button-list", "50,000 buttons", "button_list", `${PS}SlowButtonList.purs`, "All of them at once, as widgets or as plain elements."],
  ["tail-rec", "A long loop", "tail_rec", `${PS}TailRec.purs`, "Goes round a hundred times a second without piling anything up."],
  ["bug", "Effect at the end", "bug", `${PS}Bug.purs`, "Two widgets race, and one ends with an effect. This was a bug once."],
  ["performance", "A big table", "performance", "https://github.com/ajnsit/purescript-concur-react-examples", "The table app that is measured on the benchmark page."],
  ["click-counter", "Clicks and seconds", "click_counter", `${HS}concur-vdom/examples/ClickCounter.hs`, "Counts clicks anywhere on the page, and one more after a second without any."],
  ["todomvc", "TodoMVC", "todomvc", `${HS}concur-vdom/examples/Todos.hs`, "The to-do list that every framework has."],
  ["jumper", "Jumper", "jumper", `${HS}concur-vdom/examples/Mario.hs`, "Upstream this is Mario. Click Start, then walk and jump with the arrow keys."],
  ["hilo", "High or low", "hilo", `${HS}concur-vdom/examples/HiLo.hs`, "Guess the number."],
  ["splits", "Boss times", "splits", `${HS}concur-vdom/examples/KirbySuperStarUltra.hs`, "Keeps the best time for each boss. Which menu is open is not in any state."],
  ["menu", "Menu", "menu", `${HS}concur-react/examples/Menu.hs`, "A menu that opens in place."],
  ["multi-entry", "Dependent menus", "multi_entry", `${HS}concur-react/examples/MultiEntry.hs`, "What the second menu offers depends on the first."],
  ["lucky-number", "Lucky number", "snake", `${HS}concur-brick/examples/Snake.hs`, "Upstream's terminal example. Press Enter. It runs in a terminal too."],
  ["snake", "Snake", "snake", null, "The game itself, on this page and in a terminal."],
  ["seven-guis", "7GUIs", "seven_guis", "https://github.com/ajnsit/concur-7guis/blob/master/src/Main.purs", "Four small tasks that show what a library is like: a counter, a converter, a form and a timer."],
  ["crud", "7GUIs: names", "crud", null, "The fifth task: a list to filter and change. Upstream has the last three only as placeholders."],
  ["circles", "7GUIs: circles", "circles", null, "The sixth task: click to draw, click a circle to resize it, and undo it all."],
  ["cells", "7GUIs: a spreadsheet", "cells", null, "The last task: 2,600 cells with formulas. Double-click a cell, or use the arrow keys and Enter."],
  ["pipes", "Eight pipes", "pipes", "https://github.com/concurhaskell/concur-react-examples/blob/master/src/PipeWidgets.hs", "What comes out of one widget goes through a function into the next."],
  ["sortable-tree", "Sortable tree", "sortable_tree", "https://github.com/concurhaskell/concur-react-sortable-tree/blob/master/src/Main.hs", "Drag the handles, or use the arrow keys on them. Upstream wraps a React component."],
  ["squares", "Squares", "squares", `${HS}concur-sdl/examples/Hello.hs`, "Every key adds a square. Upstream draws them in a window of its own with SDL."],
  ["elsewhere", "Three counters from elsewhere", "elsewhere", null, "The first examples of Concur for React Native, Koka and Rust."],
  ["javascript", "Concur for JavaScript", "javascript", "https://github.com/ajnsit/concur-js/tree/master/src/examples", "Its menu of three examples. “Good Boy” fetches pictures from dog.ceo."],
  ["replica", "Concur Replica", "replica", "https://github.com/concurhaskell/concur-replica/blob/master/examples/Misc/Main.hs", "Upstream these run on a server, and only the changes go to the browser."],
  ["pocket-calc", "Pocket calculator", "pocket_calc", "https://github.com/purescript-concur/purescript-concur-vdom-starter/blob/master/src/SimpleCalculator.purs", "The operator goes between the numbers here. From the starter kit of the virtual DOM backend."],
  ["layout", "A page layout", "layout", "https://github.com/purescript-concur/purescript-concur-ui/blob/master/src/Main.purs", "A page with a switch in its header. Upstream it shows Concur UI, a port of Elm UI."],
].map(([id, title, file, upstream, about], app) => ({ id, title, file: `examples/${file}.blood`, upstream, about, app }));
