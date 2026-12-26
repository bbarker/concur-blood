# Concur for Blood

Concur is a way to write user interfaces in which a piece of the page is an ordinary function. It asks something, waits for the answer, and returns it. This book shows how that works in [Blood](https://github.com/anomalyco/blood). Every demo in it is running in this page, and all the Blood code comes from files that are compiled and tested.

> The book follows the outline of the [Concur documentation](https://ajnsit.github.io/concur-documentation/) by Anupam Jain, who created Concur for Haskell and PureScript. The text and the code here are new, so any mistakes are ours.

## Introduction

Most user interface libraries ask you to split a program in two. One half says what the page looks like for each state. The other half says how each event changes the state. Whatever happens *in between*, such as “first ask for the name, then greet”, is spread over both.

Concur keeps such a thing in one place. Its building block is the **widget**: a part of the page that is shown until it has a result. Widgets go together in two ways.

- **In time.** One widget follows another, and can use the result of the one before it.
- **In space.** Widgets are on the page together, and the first to finish decides.

With those two you can write a login form, a wizard or a whole application, and each of them is again a widget. A third way, [signals](#signals), is for parts of a page that always have a value.

<!-- aside: A monad and a monoid -->

If you know these two words from Haskell or PureScript, you know half of Concur already. If you don't, skip the boxes with this label. The rest of the book does without them.

- **In time, widgets are a monad.** To finish with `a` is `pure a`. To go on with the result of another widget is `>>=`, which in Blood is a `?` after the widget. A few lines that end in `?` read like a `do` block.
- **In space, widgets are a monoid.** To put two of them next to each other is `<>`, or `<|>` if you think of it as a choice. `mempty` is `ui.never()`, which shows nothing and never finishes.

The second comes from the page itself. Pieces of a page can be put next to each other, and a piece can be empty, so they are a monoid. Widgets inherit that. In PureScript there is an instance that says so: `Monoid v => Monoid (Widget v a)`, where `v` is the page.

The operators are how Haskell and PureScript write this. Blood has no operators for it, and you can't add any. (There is a `>>=`, but it shifts bits.) It has no `do` either, and its traits cannot describe a monad. There is a deeper reason, too: `a <|> b` *returns* a new widget that holds on to `a` and `b`, and in Blood a closure that holds on to something can't be returned. So a widget here draws on a `Ui` as it goes, and instead of instances there are functions that keep to the laws. Two more boxes look closer at [the monad](#return-types) and at [the monoid](#changing-the-page-on-events).

<!-- end aside -->

You need to know a little Blood: functions, `match`, `Option` and closures. You don't need to have seen Concur before. If you have, the chapter [Coming from another Concur](#coming-from-another-concur) lists what things are called here.

## Getting started

### Installation

You need two things: Blood, and a browser. This version was written with Blood 0.0.23. Blood is young and changes quickly, so another version may need small changes. Its [own page](https://github.com/anomalyco/blood) says how to install it.

Make a project and add Concur to it:

```sh
blood new hello && cd hello
blood pkg add {{REPO_URL}} --path concur --branch main
```

Then edit `package.blood`. Keep the `deps` line as the command wrote it, with its `source`. Take out `entry`, and add the last two lines:

<!-- file: starter/package.blood -->

`caps: []` says that the program may not touch files, the network or the clock. That is not a restriction here, because widgets [ask the page](#input-and-output) for such things. The `ffi` line allows the one function that the page calls.

### Your first program

Put this in `main.blood`:

<!-- file: starter/hello.blood -->

The first function is the widget, and the only part you will spend time on. `app` picks what to show. `concur_entry` is the door through which the page talks to the program, and it is the same in every project. At the end is a [test](#testing).

The page that shows it goes into `web/index.html`:

<!-- file: starter/web/index.html -->

Copy `web/concur.js` from the [repository]({{REPO_URL}}) next to it. That is the only JavaScript you need. Then test, build, and serve the folder:

```sh
blood test
blood build hello --emit cdylib --target wasm32-unknown-unknown --opt 3 -o web/app.wasm
python3 -m http.server --directory web
```

Open `http://localhost:8000`, and there is your button:

<!-- demo: tour.say_hello -->

If you have `wasm-opt` from [Binaryen](https://github.com/WebAssembly/binaryen), `wasm-opt --all-features -O4 web/app.wasm -o web/app.wasm` makes the file smaller. The repository has this project in its `starter` folder.

## A quick tour

### Anatomy of a widget

A widget is a function that takes a `concur.Ui` and returns an `Option`:

<!-- code: tour.sailor -->
<!-- demo: tour.hello -->

The `Ui` is where the widget draws. The `Option` says how far it has come:

- `.None` means that the widget is still on the page.
- `.Some(a)` means that it has finished with `a`, and its part of the page is gone.

There is no widget class and nothing to register. A widget can take more arguments, call other widgets, and be passed around like any function.

### Return types

The type in the `Option` is the type of the result. This widget finishes with a number:

<!-- code: tour.finishing -->

Another widget uses it with `?`. In Blood, `?` on an `Option` returns from the function if there is nothing there, and otherwise hands you the value. For widgets that reads as “wait for this”:

<!-- code: tour.using -->
<!-- demo: tour.numbers -->

<!-- aside: `?` is bind -->

In PureScript, `numbers` looks like this:

```purescript
numbers = do
  n <- pickANumber
  D.text ("You picked " <> show n <> ".")
```

So `n <- pickANumber` is `let n = pick_a_number(mut ui)?`, and `pure 7` is `.Some(7)`. For `f <$> widget`, write `.Some(f(widget(mut ui)?))`.

On an `Option`, `?` is the bind of `Maybe`, and here it is still that. But `.None` means “not yet” and not “nothing”. The rest of the monad is in the `Ui`. It goes through all the steps, as the state does in `State`, and remembers what the finished ones returned. [How it runs](#how-it-runs) has more about that.

The laws are of use when you tidy up. Because bind is associative, you can make any few steps in a row a widget of their own, and the page stays the same.

<!-- end aside -->

Some widgets never finish. Text is one: there is nothing about it to wait for. Such a widget fits wherever a result is wanted, whatever its type, because the result never comes. You can write that down:

<!-- code: tour.never -->

The bounds on `A` say that Concur can keep a copy of the result. You meet them only when you write widgets that work for any type.

### Composing widgets

Every HTML element is a method. It takes a closure, and the closure is given the element, here called `d`, to put things in:

<!-- code: tour.nested -->
<!-- demo: tour.drinks -->

Attributes, properties and event handlers come first, and children after them. The program stops with `attributes_and_handlers_go_before_children` if it is the other way round.

Elements that share their name with something in Blood have a prefix, as in `html_…`. SVG elements start with `svg_`. For an element or attribute that has no method, use `d.el("tag") { … }` and `d.attr("name", "value")`.

To put several things next to each other without an element around them, use `orr`:

<!-- code: tour.orr -->

A widget that you already have goes into an element with `add`:

<!-- code: tour.add -->
<!-- demo: tour.helm -->

So there are two kinds of thing to draw on, and it helps to keep them apart. On a `Ui`, things come **one after another**. In an element, they are **side by side**. `ui.div` starts an element from a `Ui`. `d.add` gives you a `Ui` inside an element.

### Event handling

A button finishes when it is clicked, and the next step takes its place:

<!-- code: tour.click -->

Behind it is a handler. A handler is given to an element, and its result becomes the result of the element. The common ones have methods of their own:

| Method | Finishes with |
| --- | --- |
| `d.on_click() { v }` | `v`, on a click. `on_double_click`, `on_focus`, `on_blur` and `on_submit` work the same way |
| `d.on_input { text => … }` | something made from the text of the field, at every change |
| `d.on_change { text => … }` | the same, when the field is left or another option is chosen |
| `d.on_check { yes => … }` | something made from the state of a checkbox |
| `d.on_enter { text => … }` | something made from the text, when Enter is pressed |
| `d.on_key("Escape") { v }` | `v`, when that key is pressed |

For all other events there is `on`. Its closure is given a `concur.Event` with the fields `value`, `key`, `checked`, `ctrl`, `shift`, `alt`, `meta`, `button`, `x` and `y`. It returns an `Option`: with `.None` it turns the event down, and the event goes on to the elements further out.

<!-- code: tour.events -->
<!-- demo: tour.pad -->

`on_only` is `on`, and also keeps the browser from reacting to the event itself.

### Changing the page on events

When one of the things in an element finishes, the whole element finishes with that result. The others are taken off the page.

<!-- code: tour.greeting -->
<!-- demo: tour.greeting -->

That is all there is to changing the page. You don't hide the buttons and show the text. The buttons are finished, so what comes next is shown.

Both handlers must give the same type, here a `str`. When different things can happen, make an `enum` of them.

<!-- aside: Elements are a monoid -->

`ui.orr` is `<>` for any number of widgets, like `mconcat`. Other elements are the same with a tag around them. The laws hold for what is on the page and for the result, and the tests of this book check them:

- **`ui.never()` adds nothing.** Next to another widget it makes no difference. An `orr` with nothing in it is `never`, so a `for` over an empty list needs no special case.
- **Grouping makes no difference.** An `orr` in an `orr` is one long `orr`. You can move some of the widgets to a function of their own, and nobody will notice.
- **Order does.** It is the order on the page. If two widgets finish at once, the first one wins.

There is one law that you might expect and that does *not* hold. It makes a difference whether a step comes after an element or inside of it. A step after the element takes the place of everything in it. A step inside of it takes only its own place, and the neighbours stay. You choose between the two all the time:

<!-- code: tour.distribute -->
<!-- demo: tour.distribute -->

In Haskell's notation, `one_drink` is `(tea <|> coffee) >>= served`, and `two_drinks` is `(tea >>= served) <|> (coffee >>= served)`.

<!-- end aside -->

### Handling several events

An element can have more than one handler. This field says what happened to it:

<!-- code: tour.field -->

The widget around it keeps the state. `forever` shows a widget, and shows it again with the result each time it finishes:

<!-- code: tour.field-state -->
<!-- demo: tour.field -->

The field keeps its text and the focus although it finishes with every letter. Concur compares the new page with the old one and changes only what is different.

### Composing widgets with events

`forever` makes a loop of any steps. If there is no state to pass on, give it `()`:

<!-- code: tour.ping-pong -->
<!-- demo: tour.ping_pong -->

With a state, it makes a counter. The counter itself is a widget that shows one number and finishes with the next. It knows nothing of the loop:

<!-- code: tour.counter -->
<!-- demo: tour.counter -->

Because the counter doesn't hold its state, many of them are easy to put together. Here each result is paired with its place in the list:

<!-- code: tour.counters -->

And whoever uses the list has all the numbers at hand:

<!-- code: tour.sum -->
<!-- demo: tour.sum -->

In an element the first to finish wins. Sometimes you want to wait for all of them. `all` shows a widget for each item, takes each off the page as it finishes, and finishes with all the results in the order of the items:

<!-- code: tour.all -->
<!-- demo: tour.full_name -->

`ui.both` does the same for two widgets of different types.

<!-- aside: The other applicative -->

`all` is a `traverse`, and `both` is `(,) <$> a <*> b`, but not with the applicative that comes with the monad. That one would ask for the last name only after the first. This one shows everything together and waits until all of it has finished, as `Concurrently` does for `IO`.

<!-- end aside -->

There are a few more loops. `loop_state` can end: its body says `.Next(state)` or `.Done(result)`. `retry_until` shows a widget again until its result will do.

### Input and output

Widgets cannot reach the world by themselves. They ask the page to do it, and that is a step like any other:

<!-- code: effects.log -->

`log` finishes at once. `delay` finishes later, and until then it is a widget that shows nothing. Put it next to a button, and you have a timer that can be stopped:

<!-- code: effects.timer -->
<!-- demo: effects.egg_timer -->

When you click *Cancel*, the timer is still running, but the element it is in has finished. Concur then tells the page to stop it. You never have to clean up after a widget.

In the same way you can show something while a file is on its way:

<!-- code: effects.fetch -->
<!-- demo: effects.fetch -->

These are the steps that ask something of the page:

| Step | What it does |
| --- | --- |
| `ui.log(line)` | writes to the console |
| `ui.delay(ms)` | waits |
| `ui.now()` | the time, in milliseconds since 1970 |
| `ui.random(below)` | a random whole number below `below` |
| `ui.fetch(url)` | gets a text: `.Ok(text)` or `.Err(problem)` |
| `ui.load(key)`, `ui.store(key, value)` | what the browser keeps for this site |
| `ui.route()`, `ui.route_change()`, `ui.go_to(route)` | the part of the address after `#` |
| `ui.key_press(take)`, `ui.keys_held(watch, known)` | keys pressed anywhere on the page |
| `ui.page_click()`, `ui.window_size(known)`, `ui.next_frame()` | clicks anywhere, the size of the window, and animation |

If you need another one, you can [add it](#effects-of-your-own).

## How it runs

You can write a good deal without this chapter. But Concur for Blood works differently from its relatives, and one rule follows from that.

### From the top, after every event

In Haskell and PureScript, a widget that waits is a value that contains the rest of the program. Blood has no such values. Here the widget simply returns `.None`, and is *called again* after the next event.

So after every event the app runs from the top. Steps that have finished don't run again: they return the result that they had. In this widget from the start of the tour, the click makes `ui.button` return `.Some(())`, and it goes on doing so in every later run:

<!-- code: questions.ask -->

Concur then compares what was drawn with what is on the page, and sends the page the differences.

Three things follow.

- **Results are kept, so they must be able to be.** A step can return numbers, a `str`, lists, and structs and enums made of these. It cannot return something borrowed.
- **Code between steps runs often.** Keep it cheap, and use `memo` for [long lists](#only-what-changed).
- **Closures and local variables start afresh in every run.** A variable that you change between two steps gets the same changes again, so it ends up the same. `names` in the [guest book](#why-the-concur-model) works that way.

### The same steps every time {#the-same-steps}

Finished steps are recognised by their order. So a widget must take the same steps as long as those steps return the same things.

Mostly this takes care of itself. Widgets cannot look at a clock or at random numbers except by a step, so there is nothing that could make them change their mind. Conditions on the results of earlier steps are fine, and so are loops.

The exception is a value that changes from outside while a widget is half-way. With `watch`, [described below](#start-over-or-stay), this is wrong:

<!-- code: questions.wrong-steps -->

After the knock, the first step has returned `()`. If the door then opens, the first step should be a field that returns a `str`. The program stops with `a_widget_must_take_the_same_steps_every_time`. If both steps had returned the same type, it could not have noticed, and the field would have got the button's answer.

With `with` the steps start over when the value changes, and all is well:

<!-- code: questions.right-steps -->

### When a part finishes

When a widget in an element finishes, so does the element, and so does everything around it up to the nearest loop. If a part of your page should stay, it must not finish. Wrap it in `forever`, as the examples in the next chapter do. If a whole page disappears after a click, this is the first thing to look for.

A loop also starts everything in it over with each round. A counter inside of a loop goes back to its first value when the loop goes round. State that must outlast a round belongs in the state of the loop, or in a wire.

## Shared state

### Wires

So far, state went down as an argument and came back as a result. That is the simplest way, and often the best. But when two distant parts of a page share something, everything between them has to pass it along. A **wire** is a shortcut: a value that several widgets can see and change.

<!-- code: wires.wire -->
<!-- demo: wires.wire -->

`local` makes the wire and gives it its first value. It lasts as long as that part of the page. `concur.Wire<str>` is a small thing to pass around, not the value itself. These steps use it:

| Step | What it does |
| --- | --- |
| `ui.with(wire) { ui, now => … }` | shows a widget with the value, and starts it over when that changes |
| `ui.watch(wire) { ui, now => … }` | shows a widget with the value, and leaves it running when that changes |
| `ui.get(wire)` | finishes at once with the value |
| `ui.receive(wire)` | waits for a change, and finishes with the new value |
| `ui.send(wire, value)` | puts in a new value |
| `ui.update(wire) { v => … }` | changes the value in place |

### Start over, or stay {#start-over-or-stay}

Click both counters below a few times, then turn the page:

<!-- code: wires.with-or-watch -->
<!-- demo: wires.both_ways -->

Use `with` when a new value means a new start, such as another user or another document. Use `watch` when the same thing goes on with new data. Remember that a widget in `watch` must take [the same steps](#the-same-steps) whatever the value is.

### State that outlives its widget

What is taken off the page is forgotten. To keep it, put it in a wire that lives further out. `internalise` does that for any widget that turns a state into the next one:

<!-- code: wires.internalise -->
<!-- demo: wires.shy_counter -->

### A part of a wire

`focus` makes a wire to a part of what another one holds. It takes a way to read the part and a way to put it back:

<!-- code: wires.focus -->
<!-- demo: wires.trip -->

### Remotes

A **remote** shows a widget in one place and gives its results in another. `render` shows the widget, and `yielded` waits for what it finishes with:

<!-- code: wires.remote -->
<!-- demo: wires.remote -->

This is handy for toolbars and menus, whose buttons are far from what they change.

## Lists

### Keys

In a list, widgets are recognised by their place. If the list is reordered or something is taken out, the state of each widget would stay in its old place and end up with the wrong item. Give each item a key, and its state moves with it:

<!-- code: wires.keys -->
<!-- demo: wires.guests -->

Order a few drinks, turn the list round, and let someone leave. Everyone keeps their own count.

A key is a `u64`, and no two items in one list may share it. Use `add_keyed` for widgets with steps, and `keyed` for elements that only show something. This also needs `watch`: after a change, `with` would start all of them over.

### Only what changed

Running the app after every event is fast, and most pages need nothing more. A list of thousands of rows can do better. `memo` takes a name for the view, a key, and what the view looks at. If that is the same as last time, the old row is copied and the closure doesn't run:

<!-- code: wires.memo -->

`memo2` is for views that look at two things, as here. What they look at must have `@derive(Hash)`. The closure must use nothing else that can change, or the row will show something old.

The [benchmark](benchmark.html) says what this gains, compared with other libraries.

## Notes on design

### The Elm architecture

In the Elm architecture there is a model, messages, a function that draws the model, and one that updates it for each message. You can write the same thing in Concur:

<!-- code: design.form -->
<!-- demo: design.form -->

The difference is at the end. An Elm program goes on for ever, but this is a widget that *finishes*. Whoever uses the form gets a filled-in form, and need not know about its messages.

So two forms are no more work than one. Here is one after another:

<!-- code: design.forms-in-turn -->

And here are all of them at once:

<!-- code: design.forms-at-once -->
<!-- demo: design.forms -->

If you do want a loop that goes on for ever, `tea` is view and update in one call. The update changes the model in place:

<!-- code: design.tea -->

### Small parts

Here is a greeter in one piece:

<!-- code: design.in-one-piece -->

It works, but nothing in it can be used elsewhere. Suppose that the page should also show who was greeted before. It is easier to change when each step is a widget of its own:

<!-- code: design.in-parts -->

Now the new version uses the same parts, and only the way they are put together is different:

<!-- code: design.with-last -->
<!-- demo: design.greeter -->

It is a good habit to end a widget at the point where its result is known, and to leave it to others to repeat it. A loop can always be put around a widget. It cannot be taken off again.

### Widgets that never finish

A dashboard has nothing to finish with. Still, new data comes in, and has to get into it. Put the dashboard next to a widget that waits for the data. When that finishes, both are taken off, and the loop shows the dashboard with the new data:

<!-- code: design.dashboard -->
<!-- demo: design.dashboard -->

That is short, and right for a page that only shows things. But look at the marks: they are part of the dashboard and have a state of their own.

<!-- code: design.notes -->

With each reading the loop goes round, and the marks go back to 0. If that matters, put the data in a wire and `watch` it. Then the dashboard stays where it is:

<!-- code: design.dashboard-watch -->
<!-- demo: design.steady_dashboard -->

## Signals

### Introduction {#signals-introduction}

The greeter in the last chapter is a loop with two steps in it. While you read the greeting, the widget as a whole has no result yet. For some parts of a page that is awkward. A slider, a colour picker or a filter *always* has a value, and what you want to know is the current one.

That is a **signal**: a part of the page that never finishes and always has a value. A widget has type `Option<A>`, and a signal just `A`. It is a function that takes a `concur.Sig`.

### Your first signal

`step` makes a signal from a widget. It starts with a value. When the widget finishes, its result is the new value, and the widget starts over:

<!-- code: signals.step -->

To put signals on a page, wrap them in `dyn_signal`. It is a widget that never finishes:

<!-- code: signals.dyn -->

### Showing things

Text and elements work among signals as they do elsewhere: `s.text(…)`, `s.div { s => … }`. An element of signals returns what its closure returns. If you have a widget that only shows something, use `display`:

<!-- code: signals.display -->

### Signals together

Signals go together by calling one after another. All of them are on the page at once, and each can use the values of those before it:

<!-- code: signals.later-from-earlier -->
<!-- demo: signals.temperatures -->

There is no subscribing and no list of what depends on what. It follows from the order in which they are written.

A list of signals is a `for` loop:

<!-- code: signals.list -->
<!-- demo: signals.hellos -->

Try this: change the second greeting, then the first. The second goes back to `?`. When a signal changes, all those **after** it start afresh, because they may have been made from its old value.

### Going round

`loop_s` gives signals the value that they returned last time. That solves two problems at once. Each greeting is started with what it had, so nothing is lost. And something at the top can show what is only known at the bottom:

<!-- code: signals.loop -->
<!-- demo: signals.title_on_top -->

### An example: a clock and two buttons

Here a clock and two buttons change the same number. Each takes the number, and passes it on:

<!-- code: signals.ticker -->
<!-- demo: signals.ticker -->

Each click also starts the current second over, because the clock starts afresh with the new number.

### Back to widgets

`one_shot` shows signals until their value is `.Some`, and finishes with it. In this way a part of the page made of signals becomes a step again:

<!-- code: signals.one-shot -->
<!-- demo: signals.order -->

`fire_once` runs a widget one time. Its value is `.None` until then.

### Notes on using signals

- **Use the order.** If one signal needs the value of another, write it later. If each needs the other, put both in a `loop_s` and take the values of the last round.
- **Keep the loop small.** What goes into `loop_s` comes out of it, so its state has to hold everything that must not be lost, and nothing more.
- **Something in a loop must wait.** A `loop_s` goes round whenever something in it changes. If a widget in it finishes at once, such as `fire_once` around `log`, it would go round for ever, and the program stops with `a_loop_must_wait_for_something`. For that there is `s.fire`: it runs a widget, and doesn't count as a change.
- **Use widgets for steps, and signals for state.** “First this, then that” is easier with `?`. “These four fields and a total” is easier with signals. `dyn_signal`, `one_shot` and `step` lead from one to the other, so you can mix them as you like.

## JavaScript

### Effects of your own

Everything that a widget asks of the page goes through `ui.call`. It takes a name and a text, and finishes with a `Result`:

<!-- code: effects.own-effect -->

On the page, an effect is a function with that name. It returns the answer or a promise of it. If it throws, the widget gets `.Err` with the message:

<!-- code: book.js digest -->

You pass your effects along when you start the app. This is how the demos in this book are started:

<!-- code: book.js mount -->
<!-- demo: effects.fingerprint -->

An effect is given a second argument, `{ signal, root, drawn }`. `signal` is an `AbortSignal` that tells it that nobody is waiting any more. `root` is the element that the app is in. `drawn` takes a function to call once the page shows the next view, because effects start before that. When you don't need an answer, use `ui.tell`, which carries on at once.

An effect that needs more than a text can take and give values of your own types. `ui.call_json` sends anything that has `std.Json`, and reads the answer into the type you ask for:

<!-- code: effects.typed-effect -->

The page still gets and gives a text, which is JSON now:

```js
price: (json) => {
  const { cents, currency } = JSON.parse(json);
  const format = new Intl.NumberFormat("en", { style: "currency", currency });
  return JSON.stringify(format.format(cents / 100));
}
```

The two types come from the function around it here. Where nothing else says them, write them down: `ui.call_json<str, Price>("price", …)?`. If the answer has another shape, the widget gets `.Err`, which says where. `ui.tell_json` is the same for `ui.tell`. In a test, `page.answer_json` gives the answer.

`mount` returns an object with an `unmount` method, which stops the app and clears its element. `app` is the number that your `app` function gets, so one file can hold many apps. The page takes the focus for a field with `autofocus`, unless you pass `autofocus: false`.

### Components made elsewhere

A component written in JavaScript goes onto the page as a custom element. `opaque` makes such an element, and leaves everything inside it alone. This one shows five stars:

<!-- code: book.js stars -->

Blood gives it attributes, and listens to its events. The `detail` of a custom event is the `value` of the `concur.Event`:

<!-- code: interop.stars -->
<!-- demo: interop.stars -->

It works in the other direction too. A custom element can call `mount` on a part of itself, and `unmount` when it is removed. The [example with JavaScript both ways](examples.html#interop) does both.

## Testing

A widget can be tested without a browser. `concur.Page` runs it, shows you the page, and lets you click and type. This is the test for the [egg timer](#input-and-output):

<!-- code: effects.timer-test -->

Time doesn't pass in a test, and nothing is fetched. The page writes down what it was asked. `waiting` lists what still needs an answer, `answer` gives one, and `fail_call` makes the oldest request with that name fail. What needs no answer, such as a line in the log, is in `told`.

| Method | What it does |
| --- | --- |
| `Page.open(widget)` | starts a widget that returns `Option<()>` |
| `page.html()`, `page.text()` | the page, as HTML or as plain text |
| `page.text_of(what)`, `page.attr(what, name)`, `page.count(what)` | the text of an element, an attribute, how many there are |
| `page.click(what)`, `page.click_nth(what, n)` | clicks |
| `page.input(what, text)`, `page.check(what, yes)`, `page.key(what, key)` | types, ticks, presses a key |
| `page.send(what, n, event, detail)` | any other event |

`what` is the exact text of an element, such as `"Cancel"`, or a small selector: a tag, `#id`, `.class`, `[name=value]`, or several of them with spaces between, for one in another. A value with spaces is written in quotes, as in a browser: `[aria-label="Your name"]`.

`blood test` runs the tests. Because no browser is started, all the tests of this book run in a few seconds.

## In the terminal

The same widgets run in a terminal. The package `concur.terminal` takes the place of the page: it lays the elements out in character cells, and turns keys and mouse clicks into the events you already know. This widget knows nothing about where it is shown:

<!-- code: terminal.panel -->

On this page it looks like this:

<!-- demo: terminal.panel -->

And this test shows how it looks in a terminal. `concur.Screen` is to a terminal what `concur.Page` is to a page:

<!-- code: terminal.panel-test -->

### A program for the terminal

Add the second package to your project:

```sh
blood pkg add {{REPO_URL}} --path concur --branch main
blood pkg add {{REPO_URL}} --name concur.terminal --path terminal --branch main \
  --caps Clock,Env,Fs,Random,Stdio,Tty --allow-ffi
```

A program that runs on its own must be allowed to use the terminal, the clock and files. Those are the `caps`. `ffi` is needed for the part of Blood's runtime that gives the terminal back in order, even if the program crashes. Your `package.blood` needs these two lines as well:

```blood
    caps: [.Clock, .Env, .Fs, .Random, .Stdio, .Tty]
    ffi: Ffi { symbols: [] }
```

This is a whole program:

<!-- file: starter/terminal/main.blood -->

```sh
blood build hello.main -o hello
./hello
```

`run` ends when the widget finishes, and then returns `true`. If the user leaves with Ctrl+C, it returns `false`. The repository has a program with 28 of the examples, from the counter to a spreadsheet and Snake:

```sh
blood build terminal_demos.main -o build/demos && build/demos
```

### Which keys do what

| Key | What it does |
| --- | --- |
| Tab, Shift+Tab | go to the next button, link or field, or to the one before |
| Enter | presses a button, follows a link, submits a form |
| Space | presses a button, ticks a box |
| Up, Down | choose an option, move in a text area, scroll, or go to the next element if there is nothing to scroll |
| Page Up, Page Down, Home, End | scroll |
| Ctrl+A, Ctrl+E, Ctrl+W, Ctrl+U, Ctrl+K | edit a field, as in a shell |
| Alt+Left | goes back to the last route |
| Ctrl+C | leaves |

The app comes first. A key that a handler takes with `on_only`, or that is in the list given to `ui.key_press`, does nothing else. One thing is different from a page: when the element with the focus is taken away, the focus goes to what is in its place. Otherwise you would have to press Tab after every step.

### What it looks like

Text flows into lines, blocks go below each other, and lists and tables look like lists and tables. Of CSS, the parts are understood that make sense for characters: colours, bold and the like, `display` with `flex`, `width`, `height`, `border`, `padding`, `margin`, `gap`, `text-align` and `white-space`, and `position: fixed` with `top`, `right`, `bottom` and `left` for things that stay in a corner. A width in `ch` counts columns. A button with a `width` or `padding` is a filled box, and all of it can be clicked. A closed `details` shows only its `summary`, which opens and closes it. You can put them in `style`, or pass a style sheet:

```blood
concur.terminal.Options { name: "todos", css: ".done { opacity: 0.5 } .board { white-space: pre }" }
```

Pictures and SVG cannot be shown. Their `alt` or `aria-label` is shown instead, which is one more reason to write it.

A program that draws the cells itself, such as a game that uses `concur.Screen` for its menus, can show them. Give the picture a size in cells, for example with `d.style("width: 4ch; height: 2em")`. The page then keeps that much room for it, and `screen.pictures()` lists the pictures on the screen, with their `src`, `alt` and `id`, their place and their size. `screen.shows(picture, x, y)` tells whether a cell belongs to the picture, and not to a menu in front of it.

### Something behind the page

A game, a clock or a picture needs more than a page: it changes by itself, many times a second. `run_with` takes a value of your own beside the widget. It is told how much time has passed, and draws behind the page, cell by cell:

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

The page and what is behind it talk in the way you know from [JavaScript](#effects-of-your-own). `ui.tell` arrives in `tell`. `ui.call` arrives in `start`, which keeps the number and answers when it likes, with `screen.reply`. If the widget is gone before that, `cancel` says so. `click` gets the clicks that hit nothing on the page. `demos/terminal/rain.blood` is a complete example.

With `screen.pictures()` it can also draw where the page has a picture. The small game among the [examples](examples.html#drop) does that: on a web page its room is an SVG, and in a terminal `demos/terminal/room.blood` draws the same room, in cells that the page keeps free.

### What is different

- `ui.fetch` is not there. It gives `.Err`, as do effects of your own in JavaScript.
- `ui.call("arg", "0")` is there in addition. It gives the first argument of the program.
- `ui.store` writes files, into `~/.local/state` and the `name` from the options.
- `ui.log` writes to standard error. If that is the same terminal, the lines appear when the program has ended.
- `ui.keys_held` is exact only in terminals that report when a key is let go, such as kitty, Ghostty and foot. In others, a key counts as let go when it stops repeating.
- `ui.window_size` counts characters, not pixels.
- There are no events for a mouse that only moves, so nothing can be dragged.

## Coming from another Concur {#coming-from-another-concur}

### What things are called

This table is for those who know [Concur for PureScript](https://github.com/purescript-concur/purescript-concur-react) or for Haskell.

| There | Here |
| --- | --- |
| `Widget HTML a` | `fn(mut ui: concur.Ui) -> Option<A>` |
| `do`, `<-` | `?` and `let` |
| `pure a` | `.Some(a)` |
| `orr`, `<\|>`, `<>` | an element, or `ui.orr { d => … }` for none |
| `andd` | `ui.all(items) { ui, item => … }`, and `ui.both` for two types |
| `forever` | `ui.forever(state) { ui, state => … }`, which also passes a state on |
| `loopState` | `ui.loop_state(state) { ui, state => … }` with `.Next` and `.Done` |
| `tea` | `ui.tea(model, view, update)` |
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
| `poll`, and `update` for signals | not there |

New here are `watch`, `get` and `update` for wires, `add_keyed` and `memo` for lists, `concur.Page` for tests, and `concur.terminal`.

`poll` and the `update` for signals finish with a signal, which you can put on the page later. That needs signals that are values. Here a signal is a function that runs from the top each time, so there is nothing to hand out. Pass on the *value* of a signal, and start a new one with it.

### Limits

Some of these come from Blood 0.0.23 and may go away.

- **Widgets must take [the same steps](#the-same-steps)** as long as the steps return the same things.
- **Loops start their widgets over** with each round, as described [above](#when-a-part-finishes).
- **A function cannot call itself from one of its own closures.** The compiler refuses it with `bad_callback`. This comes up with trees. Make the call from a second function, outside of any closure:

<!-- code: questions.recursion -->
<!-- demo: questions.folders -->

- **`.Name` needs a type that is known.** In the first handler of an element the compiler may not know yet which `enum` you mean. Write `Change.Name(…)` there. After that, `.Remember(…)` will do. For loops you can give the types: `ui.loop_state<Form, Form>(…)`.
- **Numbers may need a type** where a loop starts with one, as in `ui.forever(0i64)`.
- **Closures without arguments need the brackets** before them: `d.on_click() { … }`.

## Questions

### Why the Concur model?

Because the program then has the same shape as what it does. Suppose that you want to ask for a name and use it. In a script for the terminal that takes two lines. It does here, too:

<!-- code: questions.ask -->

In a library with views and state, there would be a state with a name that is not there yet, a view that looks whether it is, and a handler that fills it in. The order of things is then nowhere to be seen. You have to work it out.

It is easy to bear for one question. Now ask three guests in turn, and greet each of them:

<!-- code: questions.ask-three -->
<!-- demo: questions.guest_book -->

It is a `for` loop with a question in it. With views and state you would also have to keep which guest it is, whether you are asking or greeting, and the names so far. Here that is the job of the loop.

This has a price. The [rule about steps](#the-same-steps) is one that you have to know. And for a page that has no order at all, on which everything can change at any time, this style gains you little. Use [signals](#signals) or the [Elm architecture](#the-elm-architecture) for those. All of them are widgets, so you can choose anew for each part.

### Can I start in the middle of a widget?

Not directly. How far a widget has come is kept inside Concur, and you cannot store it or go back to it. After the page is loaded again, all widgets are at their first step.

If a widget should be able to go on where it was, say so in its type. Give each point at which it can be picked up a name, and write one function that goes from one to the next:

<!-- code: questions.checkpoint -->
<!-- demo: questions.order -->

Choose a drink and then load the page again: you will be asked for the size. The stage is now a plain value. It can be stored, sent to a server, or used to add a button that goes one step back. All it takes to store it here is a way to write it as text and to read it again:

<!-- code: questions.checkpoint-text -->

You need this only at the points that matter. The steps between them can stay as they are.
