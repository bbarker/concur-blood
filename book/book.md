# Concur for Blood

<!-- editing -->

In Concur, you decide what each button returns when someone clicks it. A *Tea* button can return the string `"tea"`. A *+* button can return the next number on a counter. If all you need to know is that someone clicked *Next*, the button can return `()`.

This book shows how to build user interfaces in [Blood](https://github.com/anomalyco/blood). You can run the examples right here on the page. The demos use the same Blood source files we compile and test.

<!-- changeable -->
You can also change them. Turn on the switch above, click *Edit* under a piece of code, make your change and click *Run*. The Blood compiler runs in your browser too.
<!-- end changeable -->

> Anupam Jain created Concur for Haskell and PureScript. This book follows the outline of his [Concur documentation](https://ajnsit.github.io/concur-documentation/). The prose, the Blood examples and any mistakes are ours.

## Introduction

Suppose you want to ask someone their name and then say hello. In a terminal program you'd read a line, put it in a variable and print the greeting. On the web, even this little exchange can take some organising. Where do you keep the name? How does the page know when to swap the field for the greeting?

In Concur you can keep the name in a local variable. The text field is a **widget**, a function that draws part of the page while it waits for a result. When someone presses Enter, the field returns the name. You can combine widgets in two ways.

- **In time**, one widget follows another. The text field appears first. Once it returns a name, the greeting replaces it.
- **In space**, several widgets appear together. Suppose you ask “Tea or coffee?” and display two buttons side by side. Clicking either button removes both buttons and returns the selected drink, `"tea"` or `"coffee"`.

You can use the combined widget anywhere you'd use a single widget. For example, you can wait for a whole login form to return a username and password just as you wait for a text field to return a name. Later we'll meet [signals](#signals), which let you read a value while the user is still changing it.

<!-- aside: A monad and a monoid -->

If you've used Haskell or PureScript, you may recognise both ways of combining widgets. Feel free to skip the “For functional programmers” boxes if the notation is unfamiliar.

- **In time, widgets form a monad.** `pure a` finishes immediately with `a`. Bind (`>>=`) passes one widget's result to the next. In Blood you'll see a `?` after a widget call wherever you might write `<-` in a `do` block.
- **In space, widgets form a monoid.** `<>` puts two widgets side by side. You can also read it as a choice, `<|>`. The identity, `mempty`, is `ui.never()`, which draws nothing and never finishes.

You can combine two fragments of a page, and an empty fragment leaves its neighbour unchanged. The PureScript instance `Monoid v => Monoid (Widget v a)` says that widgets inherit this structure from the view `v`.

Blood has no `do` notation or user-defined operators. (It does have `>>=`, but that shifts bits.) Its traits can't express a monad either. There's a practical wrinkle, too. In Haskell, `a <|> b` returns a widget that holds on to both `a` and `b`. Blood can't return a closure that captures those arguments. Instead, each widget draws on a `Ui` as it runs. We'll see what [the monad laws](#return-types) and [the monoid laws](#changing-the-page-on-events) let us do with these functions.

<!-- end aside -->

You'll need a little Blood, enough to recognise functions, `match`, `Option` and closures. If you already use Concur, [Coming from another Concur](#coming-from-another-concur) has a translation table.

## Getting started

### Installation

All you need is a browser and [Blood](https://github.com/anomalyco/blood). We used Blood 0.0.28 for this book. The language is still changing quickly, so you may need to adjust the examples for other versions.

Create a project and add Concur.

```sh
blood new hello && cd hello
blood pkg add {{REPO_URL}} --path concur --branch main
```

Open `package.blood`. Keep the `deps` line the command generated, including its `source`. Remove `entry` and add the `caps` and `ffi` lines shown below.

<!-- file: starter/package.blood -->

With `caps: []`, the Blood program has no direct access to files, the network or the clock. When it needs the time, for instance, it [asks the page](#input-and-output). The `ffi` line allows the page to call the exported `concur` function.

### Your first program

Replace the contents of `main.blood` with the following code.

<!-- file: starter/hello.blood -->

In `hello`, the first line displays the *Say hello* button. After the click, the second line replaces the button with “Hello, sailor!” The [test](#testing) at the bottom simulates that click and checks the greeting.

You can leave the two functions in the middle alone for now. `app` selects the widget to run and `concur_entry` handles calls from the page.

Create a `web` directory and save the following as `web/index.html`.

<!-- file: starter/web/index.html -->

Copy `web/concur.js` from the [repository]({{REPO_URL}}) into the same directory as `index.html`. Now run the test, compile the app to WebAssembly and start a local web server.

```sh
blood test
blood build hello --emit cdylib --target wasm32-unknown-unknown --opt 3 -o web/app.wasm
python3 -m http.server --directory web
```

Open `http://localhost:8000`. You should see the same button you can try here.

<!-- demo: tour.say_hello -->

You'll find the complete project in the repository's `starter` directory. To shrink the WebAssembly file, you can optionally run `wasm-opt --all-features -O4 web/app.wasm -o web/app.wasm` with `wasm-opt` from [Binaryen](https://github.com/WebAssembly/binaryen).

## A quick tour

### Anatomy of a widget

Let's take the button out of `hello` and leave just the greeting. Even this little widget takes a `concur.Ui` and returns an `Option`.

<!-- code: tour.sailor -->
<!-- demo: tour.hello -->

The widget draws on `ui`. Its return value tells the caller whether to move on.

- `.None` means “still waiting”. The widget stays on the page.
- `.Some(a)` means “finished”. The caller gets `a` and the widget leaves the page.

Our greeting returns `.None` every time. It can stay on the page for as long as you like. Like any Blood function, a widget can take extra arguments, call other functions or be passed to one.

### Return types

This number picker offers just one number, seven.

<!-- code: tour.finishing -->

The `i64` in `Option<i64>` tells us the picker returns an integer. Here's how another widget, `numbers`, uses that integer.

Read `let n = pick_a_number(mut ui)?` as “wait for the user to pick a number and store it in `n`”. While the picker returns `.None`, the `?` makes `numbers` return `.None` too. Once the picker returns `.Some(7)`, Blood binds `n` to `7` and the next line displays “You picked 7.”

<!-- code: tour.using -->
<!-- demo: tour.numbers -->

<!-- aside: `?` is bind -->

Compare `numbers` with its PureScript equivalent.

```purescript
numbers = do
  n <- pickANumber
  D.text ("You picked " <> show n <> ".")
```

So `n <- pickANumber` is `let n = pick_a_number(mut ui)?`, and `pure 7` is `.Some(7)`. For `f <$> widget`, write `.Some(f(widget(mut ui)?))`.

Blood's `?` still does the usual `Maybe` bind on an `Option`. Here `.None` means “not yet”. The `Ui` supplies the rest of the machinery. Like the state in `State`, it passes through every step, carrying the results of completed steps. We'll put that to work in [How it runs](#how-it-runs).

Associativity gives us a useful refactoring. We can pull a run of consecutive steps into a helper widget without changing what the user sees or what the caller gets back.

<!-- end aside -->

A widget that only displays “Hello, sailor!” never finishes. We can give it the return type `Option<i64>` without ever choosing an integer. In fact, the same function works for any result type `A` that Concur can store. Below, it sits next to our number picker, so `A` is `i64`.

<!-- code: tour.never -->
<!-- demo: tour.never -->

The bounds on `A` let Concur keep a copy of a result. You'll usually only need to write them when a widget is generic over its result type.

### Composing widgets

Let's put tea and coffee on the menu. Call a method for each HTML element and use the closure to fill it in. Here `d` refers to the element we're building.

<!-- code: tour.nested -->
<!-- demo: tour.drinks -->

Set attributes, properties and event handlers before adding children. If you see `attributes_and_handlers_go_before_children`, look for a handler or attribute below the first child.

Elements that share their name with something in Blood have a prefix, as in `html_…`. SVG elements start with `svg_`. For an element or attribute that has no method, use `d.el("tag") { … }` and `d.attr("name", "value")`.

Our next choice is between port and starboard. We can put the two buttons together with `orr` without adding a wrapper to the HTML.

<!-- code: tour.orr -->

Now we can drop that pair of buttons into a larger widget with `add`.

<!-- code: tour.add -->
<!-- demo: tour.helm -->

In `helm`, the paragraph and the buttons are children of the same `div`, so you see “Which way?” and both buttons **at the same time**. Click *Starboard* and the `div` returns `"starboard"`. The line **after** the `?` replaces the entire `div` with “Hard to starboard!”

### Event handling

In our first program, `ui.button` returns `.Some(())` on a click. We use `?` to wait for the click and ignore the `()`.

<!-- code: tour.click -->

So far we've let `button` handle the click for us. To attach a handler yourself, call one of these methods on the element. Whatever the handler returns becomes the element's result.

| Handler | When it runs |
| --- | --- |
| `d.on_click() { v }` | On a click. Use the same syntax for `on_double_click`, `on_focus`, `on_blur` and `on_submit` |
| `d.on_input { text => … }` | On each edit, with the current text |
| `d.on_change { text => … }` | When the user commits a change, for example by leaving a field or choosing an option |
| `d.on_check { yes => … }` | When a checkbox changes, with its new checked state |
| `d.on_enter { text => … }` | On Enter, with the current text |
| `d.on_key("Escape") { v }` | On Escape, or whichever key you name |

For other events, or for more detail about a click, use `on`. Its closure receives a `concur.Event` with fields `value`, `key`, `checked`, `ctrl`, `shift`, `alt`, `meta`, `button`, `x` and `y`. Return `.Some(result)` to accept the event or `.None` to let an enclosing element try.

Try clicking in two different corners of the pad. Hold Shift for the second click.

<!-- code: tour.events -->
<!-- demo: tour.pad -->

Use `on_only` when you also want to prevent the browser's default action.

### Changing the page on events

What happens to *Say hello* when you click *Say namaste*?

<!-- code: tour.greeting -->
<!-- demo: tour.greeting -->

Both buttons disappear. Clicking *Say namaste* makes the `div` return `"Namaste"`. The next line displays “Namaste, sailor!” in place of the whole `div`.

Since either button can supply `word`, both handlers have to return the same type. Here it's a `str`. For choices that carry different kinds of information, use an `enum`.

<!-- aside: Elements are a monoid -->

`ui.orr` combines any number of widgets, much like `mconcat`. Other elements also wrap the result in a tag. The book's tests check both the view and the return value.

- **`ui.never()` adds nothing.** Next to another widget it makes no difference. An `orr` with nothing in it is `never`, so a `for` over an empty list needs no special case.
- **Grouping makes no difference.** Flattening nested calls to `orr` preserves the view and the result. Equally, you can group a few children into a helper function.
- **Order matters.** It determines the order on the page. If two widgets finish at once, the first wins.

Does bind distribute over choice? Try ordering tea in both rows below, then see if you can still order coffee.

<!-- code: tour.distribute -->
<!-- demo: tour.distribute -->

In `one_drink`, clicking *Tea* replaces both buttons with “One tea.” In `two_drinks`, only the *Tea* button disappears. You can still click *Coffee*. In Haskell notation, `(tea <|> coffee) >>= served` and `(tea >>= served) <|> (coffee >>= served)` behave differently, so bind doesn't distribute over choice.

<!-- end aside -->

### Handling several events

This field returns `.Focused` when it gains focus and `.Typed(text)` when you edit it. Both are cases of the `Action` enum.

<!-- code: tour.field -->

`watched_field` keeps track of the current text and the number of times the field has gained focus. Each time the body of `forever` finishes, it passes an updated `Seen` record to the next round.

<!-- code: tour.field-state -->
<!-- demo: tour.field -->

Type a few letters. The focus count stays put, even though the widget finishes on every keystroke. Concur compares the new page with the old one and can leave the browser's input element in place. Click outside the field and back in to see the count go up.

### Composing widgets with events

We can alternate between *Ping* and *Pong* by waiting for a click on each button in turn. Since the order of the calls determines which button appears next, there's no state to pass between rounds. We give `forever` an empty tuple.

<!-- code: tour.ping-pong -->
<!-- demo: tour.ping_pong -->

A counter needs to remember a number between clicks. `counter` displays the current number and returns the new one after a single click. `counting` passes that number back to `counter` for the next click.

<!-- code: tour.counter -->
<!-- demo: tour.counter -->

To keep a running total for several counters, we need to know which counter changed and what its new value is. Each child returns both its index and its count.

<!-- code: tour.counters -->

`counters` updates that entry and returns the full list of counts. The parent widget can now add them up.

<!-- code: tour.sum -->
<!-- demo: tour.sum -->

To collect a full name we need both fields. Try entering your last name first and pressing Enter. That field disappears, leaving the first name for you to fill in. `all` waits for both answers and returns them in the original field order, whichever one you filled in first.

<!-- code: tour.all -->
<!-- demo: tour.full_name -->

Use `ui.both` to wait for two widgets whose results have different types.

<!-- aside: The other applicative -->

With the usual applicative for the widget monad, you'd have to enter your first name before the last name field appeared. Concur also offers a concurrent applicative, similar to `Concurrently` for `IO`. Both fields appear together. In this applicative, `all` corresponds to `traverse` and `both` to `(,) <$> a <*> b`.

<!-- end aside -->

If you know when to stop, use `loop_state`. Return `.Next(state)` for another round or `.Done(result)` to finish. For a single question you want to repeat until the answer passes a check, there's `retry_until`.

### Input and output

Suppose we'd like to know which greeting people choose. We can ask the browser to write it to the console. From the widget's point of view, that's just another step. Open the console to see the message arrive.

<!-- code: effects.log -->
<!-- demo: effects.log -->

`log` finishes immediately. `delay` waits for a timer without drawing anything. Our egg timer displays a *Cancel* button while it waits. For the demo, we'll boil the egg for just three seconds.

<!-- code: effects.timer -->
<!-- demo: effects.egg_timer -->

If you click *Cancel* first, the whole element finishes. Concur tells the browser to cancel the outstanding timer. If the timer wins, the button disappears along with “Boiling…”.

A “Fetching…” message works the same way. It shares an element with the request, so it disappears as soon as the file arrives or the request fails.

<!-- code: effects.fetch -->
<!-- demo: effects.fetch -->

Here are the built-in effects you can use in a widget.

| Step | What it does |
| --- | --- |
| `ui.log(line)` | writes to the console |
| `ui.delay(ms)` | waits for `ms` milliseconds |
| `ui.now()` | the time, in milliseconds since 1970 |
| `ui.random(below)` | a random whole number below `below` |
| `ui.fetch(url)` | fetches text and returns `.Ok(text)` or `.Err(problem)` |
| `ui.request(Request)` | sends any kind of request, with headers and a body. Returns `.Ok(reply)` with the server's status and text, or `.Err(problem)` if no reply came |
| `ui.load(key)`, `ui.store(key, value)` | read and write values in the browser's storage for this site |
| `ui.route()`, `ui.route_change()`, `ui.go_to(route)` | read, wait for changes to or set the part of the address after `#` |
| `ui.path()`, `ui.path_change(known)` | read or wait for changes to the path in the address, such as `/orders/12?page=2` |
| `ui.visit(path)`, `ui.visit_instead(path)` | go to another path, with or without a step in the browser's history |
| `ui.key_press(take)`, `ui.keys_held(watch, known)` | keys pressed anywhere on the page |
| `ui.shortcut(keys)` | waits for a shortcut anywhere on the page, such as `["Mod+k", "?"]`. `Mod` is ⌘ on a Mac and Ctrl elsewhere |
| `ui.page_click()`, `ui.window_size(known)`, `ui.next_frame()` | clicks anywhere, the size of the window, and animation |

Routes after `#` work on any web server. With `ui.path_change`, links to your app's own pages don't reload it, but the server has to answer all those addresses with the app's page.

If you need another one, you can [add it](#effects-of-your-own).

## How it runs

When you click a button, Concur runs the app again. How does it know which buttons you've already clicked?

### From the top, after every event

In Haskell and PureScript, a waiting widget can hold on to the rest of the computation. In Blood the function returns `.None`. After the next event, Concur calls the app again from the beginning.

Consider the name field from the introduction. Once you've entered your name, what keeps the field from reappearing on the next run?

<!-- code: questions.ask -->
<!-- demo: questions.ask -->

On the first run, `ui.text_field` draws a field and returns `.None`. The `?` sends us straight out of `ask_and_greet`. Type Ada and press Enter. This time the field returns `.Some("Ada")` and we reach `ui.text`. Concur compares the new view with the page and replaces the field with “Hello, Ada”.

Now imagine a click elsewhere on the page. We reach `ui.text_field` again, but Concur already has the answer to that step. It hands back `"Ada"`. You only have to introduce yourself once.

Running the app again after each event affects how you write widgets.

- **Concur stores the results of completed steps.** Numbers, strings, lists, and structs and enums made from them all work. Borrowed values can't outlive the call that produced them.
- **Code between steps runs often.** Keep it cheap, and use `memo` for [long lists](#only-what-changed).
- **Local variables start fresh.** In the [guest book](#why-the-concur-model), we create an empty list on every run. As we replay the questions, we push the same names back onto the list.

### The same steps every time {#the-same-steps}

Concur identifies completed steps by their position in the sequence. As long as earlier steps return the same values, the widget must take the same steps in the same order.

Branching on an earlier answer is fine. So is a loop. Even the time and a random number come from steps, so replaying them gives you the original values.

A value that changes outside the widget can alter the order of its steps. In this example, another widget can open or close the door. We use `watch` to read the door's current state [without restarting the widget](#start-over-or-stay).

<!-- code: questions.wrong-steps -->

Click *Knock* while the door is shut. Concur saves the button's result, `()`, for step one. If someone now opens the door, the first step becomes a text field. Concur tries to reuse `()` where the field expects a name.

The types differ, so the program stops with `a_widget_must_take_the_same_steps_every_time`. If both steps returned strings, Concur could silently reuse the wrong string. Imagine asking for a surname and getting the first name back.

<!-- changeable -->
To see the program stop, turn on [editing](#editing), click *Run* under that code, then *Knock*, then *Handle*.
<!-- end changeable -->

Replace `watch` with `with` to restart the widget whenever the door opens or closes. When the door opens, Concur has no saved result for the first step, so the name field appears.

<!-- code: questions.right-steps -->
<!-- demo: questions.door -->

### When a part finishes

If a whole panel disappears when you click one button, check which widget returned the result. A button can finish its enclosing element, which can in turn finish the panel. To let a counter handle clicks without closing the panel, wrap the counter in `forever`.

Where you put that loop matters. If you repeat the *whole panel*, a counter inside it starts again at its initial value each round. To keep the count, pass it around the outer loop or put it in a wire.

## Shared state

### Wires

So far we've passed state down as an argument and back up as a result. Suppose a greeting at the top of a page should update as you type into a field at the bottom. A **wire** lets the field and the greeting share a value. The field writes the name and the greeting reads it.

<!-- code: wires.wire -->
<!-- demo: wires.wire -->

`local` creates the wire with an empty string and keeps it alive for the duration of the enclosing widget. Both children get a handle, `concur.Wire<str>`. As you type, `name_field` sends the latest text through that handle and `with` gives the greeting a fresh copy.

| Step | What it does |
| --- | --- |
| `ui.with(wire) { ui, now => … }` | restarts the widget with the new value whenever the wire changes |
| `ui.watch(wire) { ui, now => … }` | gives the running widget the new value without restarting it |
| `ui.get(wire)` | finishes at once with the value |
| `ui.receive(wire)` | waits for a change, and finishes with the new value |
| `ui.send(wire, value)` | puts in a new value |
| `ui.update(wire) { v => … }` | changes the value in place |

### Start over, or stay {#start-over-or-stay}

Click each counter a few times, then press *Next page*. Watch what happens to the two counts.

<!-- code: wires.with-or-watch -->
<!-- demo: wires.both_ways -->

Both labels change to page 2. The `with` counter starts again at zero, while the `watch` counter keeps counting. Use `with` when switching documents should give you a fresh editor, for example. Use `watch` when you just want to update the title of the document you're editing. In the latter case, the widget must still take [the same steps](#the-same-steps).

### State that outlives its widget

Click the counter twice, hide it and bring it back. The counter disappears entirely, yet the count survives. Look for `local` outside the loop that handles *Hide* and *Show*. Its wire lives through every round, and `internalise` reads the count from it and writes each new count back.

<!-- code: wires.internalise -->
<!-- demo: wires.shy_counter -->

### A part of a wire

For our trip we need to count days and bags. Our number picker only needs to know about one number at a time. `focus` gives it a wire to a single field of `Trip`. We supply one closure to read the field and another to write it back.

<!-- code: wires.focus -->
<!-- demo: wires.trip -->

### Remotes

A **remote** lets one widget display a control and another widget wait for its result. For example, a toolbar can display colour buttons while an editor waits for the user to choose a colour.

<!-- code: wires.remote -->
<!-- demo: wires.remote -->

Here `render` displays the buttons in the toolbar. Click *red* and `yielded` returns `"red"` to the widget that displays “You chose red.”

## Lists

### Keys

Suppose Ada is first in a list of guests and Mary is last. Ada orders a drink, so the first row shows a count of one. If we reverse the list, should that count stay in the first row or move with Ada?

By default, Concur keeps the count in the first row, which now displays Mary's name. To keep Ada's count with her name, give each guest a key.

<!-- code: wires.keys -->
<!-- demo: wires.guests -->

Give Ada two drinks and Mary one. Reverse the list, then have Mary leave. Ada should still have two.

Use a stable `u64` key that's unique within the list. A guest's ID works because it stays the same when the guest moves. A row index changes. Use `add_keyed` for widgets with steps and `keyed` for elements that only display data. We also need `watch` here because `with` would restart the entire list on every change.

### Only what changed

Suppose the guest list has ten thousand rows. When you move the selection from Ada to Mary, only two rows need a new appearance. With `memo`, you give each view a name, a key and the input it depends on. If the input hasn't changed, Concur reuses the row and skips the closure.

<!-- code: wires.memo -->
<!-- demo: wires.memo -->

We use `memo2` because a row depends on two inputs, the person and whether they're selected. Notice that we pass `is_chosen`. Passing `chosen` would invalidate every row whenever we picked a new guest.

The inputs must support hashing (`@derive(Hash)`). Include every changing value the closure reads, or you risk displaying stale data.

The [benchmark](benchmark.html) compares list operations across several libraries.

## Notes on design

### The Elm architecture

A form is a good place to try the Elm architecture. The model holds the name and the state of the checkbox. The view draws them, and each edit sends a message that tells us how to update the model.

<!-- code: design.form -->
<!-- demo: design.form -->

When you click *Submit*, `.Done(now.clone())` ends the loop and returns the completed `Form`. The caller gets the name and the “Remember me” setting without having to handle individual edits.

To collect several forms in turn, call `form` in a loop.

<!-- code: design.forms-in-turn -->
<!-- demo: design.in_turn -->

Or give each person a form of their own on the same page and wait for them all with `all`.

<!-- code: design.forms-at-once -->
<!-- demo: design.forms -->

For a view that should keep running indefinitely, `tea` takes the initial model, the view and a function that updates the model in place.

<!-- code: design.tea -->
<!-- demo: design.tea -->

Every message starts the view over, along with everything in it. For text and buttons that makes no difference. A request is another matter: if it's still running when someone types a letter, Concur cancels it and sends it again. The server may have acted on the first one already, and now there are two orders.

Put requests and timers *beside* the view with `tea_beside`. They keep running while messages come and go. Order twice, then add a cup while you wait.

<!-- code: design.beside -->
<!-- demo: design.shop -->

An order runs for as long as its number is in `sending`. When it finishes, its message goes to the same `update`, which takes the number off the list. Give anything that comes and goes a key with `add_keyed`. A running step keeps the argument it started with, so if the argument changes, the key should change too.

### Small parts

Let's give our sailor a *Start over* button.

<!-- code: design.in-one-piece -->
<!-- demo: design.one_piece -->

Suppose we want to display the previous greeting while the user chooses a new one. The loop currently discards the word after each round. Let's split the code into a widget that returns the chosen word and another that displays it.

<!-- code: design.in-parts -->

The loop can now pass the chosen word to the next round. Click *Say namaste*, then *Start over*. Above the buttons you should see “Greeted before: Namaste”.

<!-- code: design.with-last -->
<!-- demo: design.greeter -->

Let a widget return its result as soon as it's available. Then the caller can use the widget once or repeat it in a loop. If you put `forever` inside the widget, the caller can never get a single result from it.

### Widgets that never finish

Our dashboard displays the engine room temperature. The display widget never finishes, but we want to update the temperature every second and a half.

Put the dashboard and `next_reading` in the same `orr`. Each time `next_reading` returns a temperature, the loop draws a fresh dashboard. Click *Start measuring*, then *Make a mark*. Watch the count when the next reading arrives.

<!-- code: design.dashboard -->
<!-- demo: design.dashboard -->

The count drops back to zero. Here's where the counter sets its initial value.

<!-- code: design.notes -->

Each reading restarts the whole dashboard, including the counter. To keep the marks, store the temperature in a wire and use `watch` to update the display. Try making a few marks again. This time the count should stay the same when the temperature changes.

<!-- code: design.dashboard-watch -->
<!-- demo: design.steady_dashboard -->

## Signals

### Introduction {#signals-introduction}

If you're adjusting the volume with a slider, you probably want to hear the volume change as you drag. Waiting until you release the slider would make it hard to find the right setting.

A **signal** always has a current value. Where a widget takes a `concur.Ui` and returns `Option<A>`, a signal takes a `concur.Sig` and returns `A`. You can use that value straight away, even if the user never touches the slider.

### Your first signal

Let's turn the greeter from the last chapter into a signal with `step`. Its value starts at `first`. Choosing a greeting puts it on screen, but look closely at the second `?`. The new word only becomes the signal's value when you click *Start over*. Then the widget is ready for another greeting.

<!-- code: signals.step -->

To use this signal inside an ordinary widget, wrap it in `dyn_signal`. The resulting widget keeps running indefinitely.

<!-- code: signals.dyn -->
<!-- demo: signals.hello -->

### Showing things

You can draw directly with `s.text(…)` and `s.div { s => … }`. A signal element returns whatever its closure returns. To reuse a widget that only draws a heading, for instance, wrap it in `display`.

<!-- code: signals.display -->

### Signals together

A temperature converter needs one set of buttons. Once we have the current temperature in Celsius, the Fahrenheit reading is ordinary arithmetic.

<!-- code: signals.later-from-earlier -->
<!-- demo: signals.temperatures -->

There's no need to subscribe to changes. We call `by_hand` first and use its result a couple of lines later. Both the buttons and the conversion stay on screen.

To see how the order of calls affects two signals, let's put two copies of the greeter in a `for` loop.

<!-- code: signals.list -->
<!-- demo: signals.hellos -->

In the second pair of buttons, choose *Say namaste* and click *Start over*. The title now reads “Greeted with: ?, Namaste”. In the first pair, choose *Say hello* and click *Start over*. The title changes to “Greeted with: Hello, ?”. The second greeting has reset.

When a signal changes, the signals **after** it start again. They might depend on its old value, just as the Fahrenheit reading depended on Celsius. Here the second greeting starts again with the `"?"` we supplied.

### Going round

We'd like to keep both greetings when either one changes. We'd also like to show the title above the buttons, even though we only know the new greetings after calling `hellos`.

`loop_s` passes the pair of greetings returned by `hellos` back to the start of the next round. The first time through, `before` holds two question marks. After that, we use the previous pair both for the title and as the initial values for the greeters. Repeat the same clicks and the title should read “Greeted with: Hello, Namaste”.

<!-- code: signals.loop -->
<!-- demo: signals.title_on_top -->

### An example: a clock and two buttons

The clock adds one to the count every second. Click *Start the clock*, then use the *+* and *−* buttons to adjust the same count.

<!-- code: signals.ticker -->
<!-- demo: signals.ticker -->

Each click starts a new round of `loop_s`, including a fresh one-second delay. If you keep clicking *−* less than a second apart, the clock won't increment the count until you pause.

### Back to widgets

The number of cups changes each time you click *+* or *−*. We want the widget to return the quantity only when you click *Order*. For that we use `one_shot`, which waits until its closure returns `.Some`.

<!-- code: signals.one-shot -->
<!-- demo: signals.order -->

While the *Order* button waits for a click, `fire_once` returns `.None` and `?` ends the closure early. Click *Order* with three cups selected and `cups` returns `.Some("3 cups of tea")`.

### Notes on using signals

- **Use earlier results.** Calculate the Fahrenheit reading after you've read the Celsius value. If two signals need each other's values, use `loop_s` to get the previous round's values.
- **Keep the loop small.** Pass back just the values the next round will need. In the clock example that's a single number.
- **Give the loop a chance to wait.** A change inside `loop_s` starts another round. Wrap `log` in `fire_once` and it finishes immediately on every round, until Concur stops with `a_loop_must_wait_for_something`. Use `s.fire` to run a widget without counting its completion as a change.
- **Decide what the caller needs.** A running total is a good fit for a signal. A submitted order is a good fit for a widget. You can move between the two with `step`, `dyn_signal` and `one_shot`.

## JavaScript

### Effects of your own

Suppose we'd like the browser to calculate a fingerprint for some text. We'll call the effect `digest`. On the Blood side, `ui.call` takes that name and the text, then waits for a `Result`.

<!-- code: effects.own-effect -->

On the JavaScript side we supply a function with the matching name. It can return the answer directly or return a promise. If it throws, the widget receives `.Err` with the error message.

<!-- code: book.js digest -->

Register the function when you mount the app. Here's how this page starts its demos.

<!-- code: book.js mount -->
<!-- demo: effects.fingerprint -->

The JavaScript function also receives a second argument, `{ signal, root, drawn }`. If the widget disappears while the request is in progress, Concur aborts the `AbortSignal` in `signal`. Your function can use that signal to cancel the request.

`root` is the app's container element. Effects can start before the browser shows the new view, so if you need to measure an element, pass a callback to `drawn`. It runs once the view is in place. For a request that needs no reply, use `ui.tell`.

To format a price, the browser needs both the amount in cents and the currency. With `ui.call_json`, we can send both fields in a `Price` record and ask for a formatted string in return. Both types need to support `std.Json`.

<!-- code: effects.typed-effect -->

JavaScript receives JSON text and sends JSON text back. Here the browser handles the currency symbol and decimal places.

<!-- code: book.js price -->
<!-- demo: effects.price -->

Blood can infer both types here. When you need to spell them out, put the reply type first, as in `ui.call_json<str, Price>("price", …)?`. If the reply has the wrong shape, `.Err` tells you where decoding failed. Use `ui.tell_json` for messages that need no reply and `page.answer_json` to supply a reply in a test.

A few details about `mount` are handy when you have several demos on one page. The `app` number goes to your Blood `app` function, so one WebAssembly file can serve them all. Pass `autofocus: false` to keep a field marked `autofocus` from taking focus. When you're done, call `unmount` on the returned object to stop the app and clear its container. If one app crashes, the others from the same file stop with it. To start over, unmount them and `load` the file again.

### Components made elsewhere

Suppose you already have a five-star rating control written in JavaScript. Wrap it in a custom element and use `opaque` to tell Concur to leave the contents to JavaScript.

<!-- code: book.js stars -->

Blood sets the `value` attribute and listens for `rate`. The custom event's `detail` arrives as `e.value`. Pick a rating, then click *Take it back* to see the attribute change the stars again.

<!-- code: interop.stars -->
<!-- demo: interop.stars -->

You can also put a Blood widget inside a custom element. Call `mount` on a container inside the element and `unmount` when the element leaves the page. The [interop example](examples.html#interop) shows both directions.

## Testing

How do you test a three-second [egg timer](#input-and-output) without waiting three seconds? Open the widget on a `concur.Page`. You can click buttons, type into fields and inspect the result, all without starting a browser.

<!-- code: effects.timer-test -->

<!-- changeable -->
With [editing](#editing) turned on, click *Run* to run the test on this page. Then change one of the texts it looks for and watch it fail.
<!-- end changeable -->

After the first click, `waiting` contains `"delay 3000"`. Clicking *Cancel* removes that request. The second time we start the timer, `page.answer("delay", "")` simulates the end of the three-second delay immediately.

Network requests work the same way. Use `answer` to supply a response or `fail_call` to fail the oldest pending request with that name. Messages that need no reply, such as log entries, appear in `told`.

| Method | What it does |
| --- | --- |
| `Page.open(widget)` | starts a widget that returns `Option<()>` |
| `page.html()`, `page.text()` | the page, as HTML or as plain text |
| `page.text_of(what)`, `page.attr(what, name)`, `page.count(what)` | read an element's text or attribute, or count matches |
| `page.click(what)`, `page.click_nth(what, n)` | click a matching element |
| `page.input(what, text)`, `page.check(what, yes)`, `page.key(what, key)` | types, ticks, presses a key |
| `page.send(what, n, event, detail)` | any other event |

For `what`, give the exact text of an element (`"Cancel"`) or a simple selector. You can use a tag, `#id`, `.class` or `[name=value]`. Separate selectors with spaces to find descendants, as in `form input`. Quote attribute values that contain spaces, as in `[aria-label="Your name"]`.

Run the tests with `blood test`.

## In the terminal

The same `panel` function counts cups of coffee in a browser and in a terminal. Only the code that runs it needs to know where to display it.

<!-- code: terminal.panel -->

Try the browser version first.

<!-- demo: terminal.panel -->

In a terminal, `concur.terminal` lays out the elements in character cells and translates key presses and mouse clicks into widget events. To test the terminal layout, open the panel on a `concur.Screen`. The first button has focus, so pressing Enter increases the count from three to four.

<!-- code: terminal.panel-test -->

### A program for the terminal

For a new project, add both packages. If you already have `concur`, you only need the second command.

```sh
blood pkg add {{REPO_URL}} --path concur --branch main
blood pkg add {{REPO_URL}} --name concur.terminal --path terminal --branch main \
  --caps Clock,Env,Fs,Random,Stdio,Tty --allow-ffi
```

The terminal program itself now needs access to the clock, files and terminal. The runtime also uses FFI to restore the terminal settings if the program crashes. Include both declarations in `package.blood`.

```blood
    caps: [.Clock, .Env, .Fs, .Random, .Stdio, .Tty]
    ffi: Ffi { symbols: [] }
```

Here's a complete terminal greeter. The sample comes from a package called `hello_terminal`. If you're following along in the `hello` project, save it as `main.blood` and change the first line to `namespace hello` to match the build command below.

<!-- file: starter/terminal/main.blood -->

```sh
blood build hello.main -o hello
./hello
```

Click *Bye* and the widget finishes, so `run` returns `true`. Leave with Ctrl+C and it returns `false`.

From the repository root you can also run 28 examples, including a spreadsheet and Snake.

```sh
blood build terminal_demos.main -o build/demos && build/demos
```

### Which keys do what

| Key | What it does |
| --- | --- |
| Tab, Shift+Tab | move focus forwards or backwards through buttons, links and fields |
| Enter | presses a button, follows a link, submits a form |
| Space | presses a button, ticks a box |
| Up, Down | choose an option, move in a text area, scroll, or go to the next element if there is nothing to scroll |
| Page Up, Page Down, Home, End | scroll |
| Ctrl+A, Ctrl+E, Ctrl+W, Ctrl+U, Ctrl+K | edit a field, as in a shell |
| Alt+Left | goes back to the last route |
| Ctrl+C | exits the program |

The terminal normally handles the keys listed above. If your app handles a key with `on_only` or includes it in the list passed to `ui.key_press`, the terminal skips its usual action for that key.

Try answering the greeter using just the keyboard. Press Enter to submit your name. Focus moves from the text field to the *Bye* button that replaces it, so pressing Enter again exits the program.

### What it looks like

The coffee panel is `30ch` wide, so it takes up 30 columns. Text wraps, blocks stack vertically, and lists and tables keep their structure. Give a button a `width` or `padding` and the entire box becomes clickable. A closed `details` shows just its `summary`, which you can use to toggle it open and shut.

The terminal supports a subset of CSS. You can set colours and bold text, use `display: flex`, and control `width`, `height`, `border`, `padding`, `margin`, `gap`, `text-align` and `white-space`. To pin something to a corner, combine `position: fixed` with `top`, `right`, `bottom` or `left`. If such a box is taller than the screen, it scrolls, and `position: sticky; bottom: 0` keeps its last part in sight. Set these in `style` or pass a style sheet in the options.

```blood
concur.terminal.Options { name: "todos", css: ".done { opacity: 0.5 } .board { white-space: pre }" }
```

By default the terminal shows the `alt` text or `aria-label` in place of an image or SVG. It's worth checking how your page reads with just those labels.

If your program draws its own cells, you can reserve room for an image with `d.style("width: 4ch; height: 2em")`. Call `screen.pictures()` to get each picture's position, size, `src`, `alt` and `id`. Before painting a cell, check `screen.shows(picture, x, y)` so you don't paint over a menu in front of it.

### Something behind the page

To animate waves behind the page, pass a `Sea` to `run_with`. The terminal calls `tick` with the elapsed time even when nobody presses a key. Each tick draws a new backdrop, one cell at a time.

```blood
struct Sea { time: f64 }

impl concur.terminal.Extra for Sea {
    fn tick(mut extra: Self, mut screen: concur.Screen, seconds: f64) {
        extra.time += seconds
        let cells: Vec<concur.Cell> = []
        for y in 0..screen.height() {
            for x in 0..screen.width() {
                let up = ((x.to_f64() * 0.3 + extra.time).sin() * 3.0 + 6.0).to_u64()
                cells.push(concur.Cell.new(if y == up { '~' } else { ' ' }, concur.Paint { fg: concur.RGB | 0x6fa8dc }))
            }
        }
        screen.backdrop(move cells)
    }
    // start, cancel, tell and click: see below.
}

let sea = Sea { time: 0.0 }
concur.terminal.run_with(app, concur.terminal.Options { name: "sea", rate: 30 }, mut sea)?
```

The widget can talk to `Sea` using the same calls we used for [JavaScript](#effects-of-your-own). Implement `tell` to handle `ui.tell`. For `ui.call`, `start` receives a request ID. Keep the ID and pass it to `screen.reply` when the answer is ready. If the widget goes away first, `cancel` lets you know. The `click` method receives clicks that miss every element on the page. See `demos/terminal/rain.blood` for a complete implementation.

You can also use `screen.pictures()` to draw inside the layout. In [this game](examples.html#drop), the browser displays a room as an SVG. In the terminal, `demos/terminal/room.blood` draws the room in the cells reserved for that SVG.

### What is different

- `ui.fetch`, `ui.request` and calls to JavaScript effects return `.Err` in the standard terminal runner.
- `ui.call("arg", "0")` reads the program's first command-line argument.
- `ui.store` writes files under `~/.local/state`, in a directory named after the `name` option.
- `ui.log` writes to standard error. If that is the same terminal, the lines appear when the program has ended.
- `ui.keys_held` is exact only in terminals that report key releases, such as kitty, Ghostty and foot. Elsewhere, Concur assumes you've released a key when it stops repeating.
- `ui.window_size` counts characters, not pixels.
- The terminal receives clicks but no mouse movement events, so dragging is unavailable.

## Coming from another Concur {#coming-from-another-concur}

### What things are called

If you've written widgets in [PureScript](https://github.com/purescript-concur/purescript-concur-react) or Haskell, use this table to find the corresponding Blood calls.

| There | Here |
| --- | --- |
| `Widget HTML a` | `fn(mut ui: concur.Ui) -> Option<A>` |
| `do`, `<-` | `?` and `let` |
| `pure a` | `.Some(a)` |
| `orr`, `<\|>`, `<>` | an element, or `ui.orr { d => … }` to group widgets without an HTML wrapper |
| `andd` | `ui.all(items) { ui, item => … }`, and `ui.both` for two types |
| `forever` | `ui.forever(state) { ui, state => … }`, which also passes a state on |
| `loopState` | `ui.loop_state(state) { ui, state => … }` with `.Next` and `.Done` |
| `tea` | `ui.tea(model, view, update)`, or `ui.tea_beside(model, view, beside, update)` when requests should outlive a message |
| `retryUntil`, `retryUntilLoop` | `ui.retry_until`, `ui.retry_until_loop` |
| `empty`, `mempty` | `ui.never()` |
| `x <$ button [onClick] […]` | `d.button("…") { x }`, or `d.button_with { d => … }` with a body |
| `textInputEnter`, `textInputWithButton` | `ui.text_field`, `ui.text_field_with_button` |
| `liftEffect`, `liftAff` | `ui.call` and `ui.tell`, with [effects on the page](#effects-of-your-own) |
| `runWidgetInDom` | `mount(element)` in JavaScript, or `concur.terminal.run` |
| `local`, `with`, `send`, `receive` | `ui.local`, `ui.with`, `ui.send`, `ui.receive` |
| `mapWire` | `ui.focus` |
| `internalise` | `ui.internalise` |
| `remoteWidget` | `ui.remote`, `ui.render`, `ui.yielded` |
| `dyn` | `ui.dyn_signal` |
| `step`, `loopW` | `s.step`, for both |
| `display`, `always`, `hold` | `s.display`, `s.always`, `s.hold` |
| `loopS` | `s.loop_s` |
| `foldp` | `s.foldp` |
| `fireOnce`, `fireOnce_` | `s.fire_once`, `s.fire` |
| `justWait`, `justEffect` | `s.just_wait`, `s.just_effect` |
| `oneShot`, `demand`, `demand'` | `ui.one_shot` |
| `demandLoop`, `stateLoopS` | `ui.demand_loop`, `s.state_loop` |
| `poll`, and `update` for signals | no direct equivalent |

Blood also has `watch`, `get` and `update` for wires, `add_keyed` and `memo` for lists, `concur.Page` for tests, and `concur.terminal`.

The last row deserves an explanation. Both `poll` and the signal version of `update` return a signal you can use later. In Blood we run the signal function again on each pass. To pick up where you left off, save the signal's current *value* and use it to initialise a new signal.

### Limits

Some of these restrictions are specific to Blood 0.0.28.

- **Widgets must take [the same steps](#the-same-steps)** whenever earlier steps return the same values.
- **Loops start their widgets over** with each round, as described [above](#when-a-part-finishes).
- **A function can't call itself from inside one of its own closures.** If you hit `bad_callback` while drawing a tree, move the recursive call into a helper. Here `folder` draws a single entry and `folders` visits its children.

<!-- code: questions.recursion -->
<!-- demo: questions.folders -->

- **Give the compiler a starting type.** In the first event handler, Blood may need `Change.Name(…)` to identify the enum. Once it knows the type, `.Remember(…)` is enough. You can also specify loop types explicitly with `ui.loop_state<Form, Form>(…)`.
- **Numeric literals may need a suffix.** For example, `ui.forever(0i64)` starts the loop with a signed 64-bit integer.
- **Keep the parentheses on calls with no arguments** before a trailing closure, as in `d.on_click() { … }`.

## Questions

### Why the Concur model?

Concur lets you write a sequence of interactions in the order the user experiences them. Take the example from the introduction. The first line asks for a name and the second displays the greeting.

<!-- code: questions.ask -->

By the time we reach `ui.text`, we know we have a name. There's no need to decide how to represent a missing name, or what the greeting should look like while we're waiting for one.

Now suppose we want to greet three guests in turn. For each guest, we ask for a name, display a greeting and wait for a click on *Next*.

<!-- code: questions.ask-three -->
<!-- demo: questions.guest_book -->

The loop variable `i` tells us which guest we're greeting. The first `?` waits for a name. The second waits for *Next*. Once the user clicks it, we add the name to the list and move on to the next guest.

This works because Concur [remembers the result of each completed step](#the-same-steps). For a page full of controls that users can adjust in any order, consider [signals](#signals) or the [Elm architecture](#the-elm-architecture). You can still use a sequence of widgets for a task with a clear order, such as confirming a booking.

### Can I start in the middle of a widget?

Suppose you've ordered coffee and the page reloads before you can pick a size. Can Concur take you straight back to “How much coffee?”

Concur keeps track of your place while the widget runs, but a reload loses that information. To resume an order, we need to save something ourselves.

Represent each stage of the order as a case of an enum. For example, `Stage.Size("Coffee")` records that the customer chose coffee and still needs to choose a size. The `next_stage` function displays the current question and returns the next stage.

<!-- code: questions.checkpoint -->
<!-- demo: questions.order -->

Choose *Coffee* and reload this page before picking a size. You should be back at the size question. Since the stage is an ordinary value, we could also send it to a server or keep the previous stage for a *Back* button. For browser storage we just need to convert it to text and back.

<!-- code: questions.checkpoint-text -->

Save only the stages you want users to be able to resume. For example, if you save the choice of drink but skip saving the size, the customer will have to choose a size again after a reload.
