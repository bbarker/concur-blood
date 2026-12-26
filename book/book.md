# Concur for Blood

What does a button return? In Concur, you get to choose. A *Tea* button might return the string `"tea"`, a *+* button the next number on a counter, and a *Next* button just `()`. Sometimes all you want to know is that someone clicked it.

This book shows how to build user interfaces in [Blood](https://github.com/anomalyco/blood). You can run the examples right here on the page. The demos use the same Blood source files we compile and test.

> Anupam Jain created Concur for Haskell and PureScript. This book follows the outline of his [Concur documentation](https://ajnsit.github.io/concur-documentation/). The prose, the Blood examples and any mistakes are ours.

## Introduction

Suppose you want to ask someone their name and then say hello. In a terminal program you'd read a line, put it in a variable and print the greeting. On the web, even this little exchange can take some organising. Where do you keep the name? How does the page know when to swap the field for the greeting?

In Concur you can keep the name in a local variable. The field is a **widget**, a function that draws part of the page while it waits for a result. When someone presses Enter, the field returns the name and the next line of your program can use it. There are two ways to put widgets together.

- **In time**, one widget follows another. First the field, then the greeting.
- **In space**, several widgets appear together. Offer *Tea* and *Coffee* side by side and the first click settles the question.

Either way, the result is another widget. A caller can wait for a whole login form just as it waits for a single button. Later we'll meet [signals](#signals), which let you read a value even while the user is still changing it.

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

All you need is a browser and [Blood](https://github.com/anomalyco/blood). We used Blood 0.0.23 for this book. The language is still changing quickly, so you may need to adjust the examples for other versions.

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

Read `hello` first. Try to guess what you'll see before and after the click, then check your answer against the [test](#testing) at the bottom.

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

Here's a number picker. Admittedly, the choice is a little limited.

<!-- code: tour.finishing -->

The `i64` in `Option<i64>` tells us what we'll get when the button is clicked. How do we get at that number?

Blood's `?` does exactly what we need. If the picker returns `.None`, `numbers` immediately returns `.None` too. If it returns `.Some(7)`, Blood binds `n` to `7` and displays “You picked 7.” Read the first line as “wait for a number”.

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

What number should “Hello, sailor!” return? It never finishes, so we'll never have to supply one. In fact we can promise the caller any result type `A` that Concur can store.

<!-- code: tour.never -->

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

Look at the two bits of text in `helm`. “Which way?” appears **alongside** the buttons because it belongs to the same element. “Hard to starboard!” appears **after** the buttons because it follows the `?` on `ui.div`. Use `d.add` when you want a child to have a sequence of its own.

### Event handling

Remember the button from our first program? The click is all we care about here, so we can ignore its return value.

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

Both buttons disappear. Either click supplies the result of the whole `div`, so the greeting takes the place of the pair. There's no flag to set or second button to hide.

Since either button can supply `word`, both handlers have to return the same type. Here it's a `str`. For choices that carry different kinds of information, use an `enum`.

<!-- aside: Elements are a monoid -->

`ui.orr` combines any number of widgets, much like `mconcat`. Other elements also wrap the result in a tag. The book's tests check both the view and the return value.

- **`ui.never()` adds nothing.** Next to another widget it makes no difference. An `orr` with nothing in it is `never`, so a `for` over an empty list needs no special case.
- **Grouping makes no difference.** Flattening nested calls to `orr` preserves the view and the result. Equally, you can group a few children into a helper function.
- **Order matters.** It determines the order on the page. If two widgets finish at once, the first wins.

Does bind distribute over choice? Try ordering tea in both rows below, then see if you can still order coffee.

<!-- code: tour.distribute -->
<!-- demo: tour.distribute -->

In `one_drink`, `served` follows the whole choice, `(tea <|> coffee) >>= served`. In `two_drinks`, each button has its own next step, `(tea >>= served) <|> (coffee >>= served)`. Only the button you clicked gives way to your drink. So moving a step inside the choice changes the program.

<!-- end aside -->

### Handling several events

A text field can tell us two quite different things. It can report that it gained focus, or it can hand us the text someone just typed. We'll give each event its own case in `Action`.

<!-- code: tour.field -->

The field reports one event at a time. To keep a running count, `watched_field` passes a `Seen` record around a loop. Each time the body of `forever` finishes, its result becomes the argument for the next round.

<!-- code: tour.field-state -->
<!-- demo: tour.field -->

Type a few letters. The focus count stays put, even though the widget finishes on every keystroke. Concur compares the new page with the old one and can leave the browser's input element in place. Click outside the field and back in to see the count go up.

### Composing widgets with events

How much state do you need for a game of ping-pong? The order of the two calls already tells us whose turn it is, so we can give `forever` an empty tuple.

<!-- code: tour.ping-pong -->
<!-- demo: tour.ping_pong -->

A counter does need to remember a number. Look at where the loop goes. `counter` shows the current number and returns the next one after a single click. `counting` decides to keep going.

<!-- code: tour.counter -->
<!-- demo: tour.counter -->

That little division of labour pays off when we want several counters and a running total. Pair each new count with its position so we know which entry to replace.

<!-- code: tour.counters -->

The parent now has all the numbers it needs to work out the total.

<!-- code: tour.sum -->
<!-- demo: tour.sum -->

So far we've taken the first answer and moved on. A form usually needs *every* answer. Try filling in the last name first and pressing Enter. That field disappears, leaving the first name for you to fill in. `all` returns the answers in the original field order, whichever way round you entered them.

<!-- code: tour.all -->
<!-- demo: tour.full_name -->

`ui.both` does the same for two widgets of different types.

<!-- aside: The other applicative -->

`all` is a `traverse`, and `both` is `(,) <$> a <*> b`, but not with the applicative that comes with the monad. That one would ask for the last name only after the first. This one shows everything together and waits until all of it has finished, as `Concurrently` does for `IO`.

<!-- end aside -->

If you know when to stop, use `loop_state`. Return `.Next(state)` for another round or `.Done(result)` to finish. For a single question you want to repeat until the answer passes a check, there's `retry_until`.

### Input and output

Suppose we'd like to know which greeting people choose. We can ask the browser to write it to the console. From the widget's point of view, that's just another step.

<!-- code: effects.log -->

`log` finishes immediately. `delay` waits for a timer without drawing anything. Put `delay` alongside a *Cancel* button and we have a race. For the sake of the demo, we'll assume you like your eggs boiled for three seconds.

<!-- code: effects.timer -->
<!-- demo: effects.egg_timer -->

If you click *Cancel* first, the whole element finishes. Concur tells the browser to cancel the outstanding timer. If the timer wins, the button disappears along with “Boiling…”.

A “Fetching…” message works the same way. It shares an element with the request, so it disappears as soon as the file arrives or the request fails.

<!-- code: effects.fetch -->
<!-- demo: effects.fetch -->

Here are the built-in requests you can make from a widget.

| Step | What it does |
| --- | --- |
| `ui.log(line)` | writes to the console |
| `ui.delay(ms)` | waits for `ms` milliseconds |
| `ui.now()` | the time, in milliseconds since 1970 |
| `ui.random(below)` | a random whole number below `below` |
| `ui.fetch(url)` | fetches text and returns `.Ok(text)` or `.Err(problem)` |
| `ui.load(key)`, `ui.store(key, value)` | read and write values in the browser's storage for this site |
| `ui.route()`, `ui.route_change()`, `ui.go_to(route)` | read, wait for changes to or set the part of the address after `#` |
| `ui.key_press(take)`, `ui.keys_held(watch, known)` | keys pressed anywhere on the page |
| `ui.page_click()`, `ui.window_size(known)`, `ui.next_frame()` | clicks anywhere, the size of the window, and animation |

If you need another one, you can [add it](#effects-of-your-own).

## How it runs

By now you may be wondering where `?` keeps the rest of your program while it waits for a click. The short answer is that it doesn't.

### From the top, after every event

In Haskell and PureScript, a waiting widget can hold on to the rest of the computation. In Blood the function returns `.None`. After the next event, Concur calls the app again from the beginning.

Take the exchange we imagined in the introduction. How many times will it ask for your name?

<!-- code: questions.ask -->

On the first run, `ui.text_field` draws a field and returns `.None`. The `?` sends us straight out of `ask_and_greet`. Type Ada and press Enter. This time the field returns `.Some("Ada")` and we reach `ui.text`. Concur compares the new view with the page and replaces the field with “Hello, Ada”.

Now imagine a click elsewhere on the page. We reach `ui.text_field` again, but Concur already has the answer to that step. It hands back `"Ada"`. You only have to introduce yourself once.

This explains a few things you'll run into when writing widgets.

- **Concur stores the results of completed steps.** Numbers, strings, lists, and structs and enums made from them all work. Borrowed values can't outlive the call that produced them.
- **Code between steps runs often.** Keep it cheap, and use `memo` for [long lists](#only-what-changed).
- **Local variables start fresh.** In the [guest book](#why-the-concur-model), we create an empty list on every run. As we replay the questions, we push the same names back onto the list.

### The same steps every time {#the-same-steps}

How does Concur know which answer belongs to which question? It counts steps. As long as earlier steps give the same answers, the widget must take the same steps in the same order.

Branching on an earlier answer is fine. So is a loop. Even the time and a random number come from steps, so replaying them gives you the original values.

Trouble starts when a value can change *outside* that sequence. In this example someone else controls the door. The [choice between with and watch](#start-over-or-stay) determines whether we start over when the door opens. Here's what goes wrong if we use `watch`.

<!-- code: questions.wrong-steps -->

Knock while the door is shut. Concur records `()` as the answer to step one. Now someone opens the door. Suddenly step one is a text field, and Concur has a knock where it needs a name.

Here the types differ, so the program stops with `a_widget_must_take_the_same_steps_every_time`. Two questions that both returned strings would be trickier. The second could silently inherit the first one's answer.

Switch to `with` and opening the door starts a fresh conversation. There's no old answer to get in the way.

<!-- code: questions.right-steps -->

### When a part finishes

If a whole panel disappears when you click one button, look for the widget that just finished. Its result can finish the enclosing element, too, and keep travelling outwards until a caller uses it. To keep a counter running alongside the rest of the panel, put `forever` around the counter.

Where you put that loop matters. If you repeat the *whole panel*, a counter inside it starts again at its initial value each round. To keep the count, pass it around the outer loop or put it in a wire.

## Shared state

### Wires

So far we've passed state down as an argument and back up as a result. But suppose a greeting should change as you type, even when the field and the greeting live in distant corners of the page. We can give them a **wire**, a shared value that one widget writes and the other reads.

<!-- code: wires.wire -->
<!-- demo: wires.wire -->

`local` creates the wire with an empty string and keeps it alive for the duration of the enclosing widget. Both children get a handle, `concur.Wire<str>`. As you type, `name_field` sends the latest text through that handle and `with` gives the greeting a fresh copy.

| Step | What it does |
| --- | --- |
| `ui.with(wire) { ui, now => … }` | shows a widget with the value, and starts it over when that changes |
| `ui.watch(wire) { ui, now => … }` | shows a widget with the value, and leaves it running when that changes |
| `ui.get(wire)` | finishes at once with the value |
| `ui.receive(wire)` | waits for a change, and finishes with the new value |
| `ui.send(wire, value)` | puts in a new value |
| `ui.update(wire) { v => … }` | changes the value in place |

### Start over, or stay {#start-over-or-stay}

Click each counter a few times, then press *Next page*. Which count would you expect to keep?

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

A toolbar button often belongs to the editor below it. A **remote** lets the toolbar decide where to draw the button and the editor decide what to do with the click.

<!-- code: wires.remote -->
<!-- demo: wires.remote -->

Here `render` puts the colour buttons on the page. Follow the result of a click to `yielded` to see where the chosen colour ends up.

## Lists

### Keys

Ada orders a drink. We reverse the guest list and suddenly Mary has a drink she never ordered. What went wrong?

By default, a widget's state belongs to its position in the list. The first row kept its count when it changed hands. In the version below, each guest has a key so the count travels with the guest.

<!-- code: wires.keys -->
<!-- demo: wires.guests -->

Give Ada two drinks and Mary one. Reverse the list, then have Mary leave. Ada should still have two.

Choose a stable `u64` key, unique within the list. An index would put us right back where we started. Use `add_keyed` for widgets with steps and `keyed` for elements that only display data. We also need `watch` here because `with` would restart the entire list on every change.

### Only what changed

Suppose the guest list has ten thousand rows. When you move the selection from Ada to Mary, only two rows need a new appearance. With `memo`, you give each view a name, a key and the input it depends on. If the input hasn't changed, Concur reuses the row and skips the closure.

<!-- code: wires.memo -->

We use `memo2` because a row depends on two inputs, the person and whether they're selected. Notice that we pass `is_chosen`. Passing `chosen` would invalidate every row whenever we picked a new guest.

The inputs must support hashing (`@derive(Hash)`). Include every changing value the closure reads, or you risk displaying stale data.

The [benchmark](benchmark.html) compares list operations across several libraries.

## Notes on design

### The Elm architecture

A form is a good place to try the Elm architecture. The model holds the name and the state of the checkbox. The view draws them, and each edit sends a message that tells us how to update the model.

<!-- code: design.form -->
<!-- demo: design.form -->

The interesting case is `.Submit`. At that point the widget has everything the caller wanted, so it returns the completed `Form`. The caller never has to handle a keystroke or a checkbox message.

To collect several forms in turn, call `form` in a loop.

<!-- code: design.forms-in-turn -->

Or give each person a form of their own on the same page and wait for them all with `all`.

<!-- code: design.forms-at-once -->
<!-- demo: design.forms -->

For a view that should keep running indefinitely, `tea` takes the initial model, the view and a function that updates the model in place.

<!-- code: design.tea -->

### Small parts

Let's give our sailor a *Start over* button.

<!-- code: design.in-one-piece -->

Now suppose we'd like to show the previous greeting while the reader picks a new one. The loop above already knows which word they chose, but it throws that word away. Let's pull out the two steps.

<!-- code: design.in-parts -->

We can now keep the word by changing the loop alone. Choose *Say namaste*, then *Start over*.

<!-- code: design.with-last -->
<!-- demo: design.greeter -->

A useful place to end a widget is the moment you know its answer. The caller can always put a loop around it. It's much harder for the caller to get a single answer out of a widget that loops forever.

### Widgets that never finish

The engine room needs a temperature display. It could sit there all day without returning anything, so how do we get a new reading onto the screen?

One way is to put the dashboard alongside `next_reading`. Each time a reading arrives, the loop draws a fresh dashboard. Start measuring and make a few marks as fast as you can.

<!-- code: design.dashboard -->
<!-- demo: design.dashboard -->

Where did the marks go? Here's the counter that keeps track of them.

<!-- code: design.notes -->

Every second and a half, the next reading ends the round and takes the marks with it. Let's put the temperature in a wire instead. Now `watch` can show the latest reading while the counter goes on counting. Try making a few more marks.

<!-- code: design.dashboard-watch -->
<!-- demo: design.steady_dashboard -->

## Signals

### Introduction {#signals-introduction}

When is a slider finished? You could wait for someone to let go of the thumb, but if it controls the volume you'd probably like to hear the difference as you drag.

A **signal** always has a current value. Where a widget takes a `concur.Ui` and returns `Option<A>`, a signal takes a `concur.Sig` and returns `A`. You can use that value straight away, even if the user never touches the slider.

### Your first signal

Let's turn the greeter from the last chapter into a signal with `step`. Its value starts at `first`. Choosing a greeting puts it on screen, but look closely at the second `?`. The new word only becomes the signal's value when you click *Start over*. Then the widget is ready for another greeting.

<!-- code: signals.step -->

To use this signal inside an ordinary widget, wrap it in `dyn_signal`. The resulting widget keeps running indefinitely.

<!-- code: signals.dyn -->

### Showing things

You can draw directly with `s.text(…)` and `s.div { s => … }`. A signal element returns whatever its closure returns. To reuse a widget that only draws a heading, for instance, wrap it in `display`.

<!-- code: signals.display -->

### Signals together

A temperature converter needs one set of buttons. Once we have the current temperature in Celsius, the Fahrenheit reading is ordinary arithmetic.

<!-- code: signals.later-from-earlier -->
<!-- demo: signals.temperatures -->

There's no need to subscribe to changes. We call `by_hand` first and use its result a couple of lines later. Both the buttons and the conversion stay on screen.

Order has a less obvious consequence when we put two independent greetings in a `for` loop.

<!-- code: signals.list -->
<!-- demo: signals.hellos -->

In the second pair of buttons, choose *Say namaste* and click *Start over*. The title now reads “Greeted with: ?, Namaste”. In the first pair, choose *Say hello* and click *Start over*. Where did “Namaste” go?

When a signal changes, the signals **after** it start again. They might depend on its old value, just as the Fahrenheit reading depended on Celsius. Here the second greeting starts again with the `"?"` we supplied.

### Going round

We already have both words at the bottom of the function. If only we had them at the top, we could use them as the starting values and put the title above the buttons while we're at it.

That's what `loop_s` does. The first time through, `before` holds two question marks. On each subsequent round it holds the pair that `hellos` returned last time. Repeat the experiment above and you should end up with “Hello, Namaste”.

<!-- code: signals.loop -->
<!-- demo: signals.title_on_top -->

### An example: a clock and two buttons

Let's give the buttons a little competition. Every second the clock adds one to the number. You can add or subtract one yourself. Try keeping the count at zero.

<!-- code: signals.ticker -->
<!-- demo: signals.ticker -->

Each click starts a new round of `loop_s`, including a fresh one-second delay. If you're quick enough with the minus button, you can get well below zero before the clock gets a turn.

### Back to widgets

While you're deciding how much tea to order, the number of cups is a signal. The kitchen would prefer a single answer. `one_shot` turns the whole exchange into a widget that finishes as soon as the closure returns `.Some`.

<!-- code: signals.one-shot -->
<!-- demo: signals.order -->

`fire_once` runs the *Order* button once. Until the click it returns `.None`, so `?` ends the closure early. On the click we reach the last line and send the current quantity to the kitchen.

### Notes on using signals

- **Check the order first.** If one signal needs another's value, put it second. If each needs the other, use `loop_s` to get the previous round's values.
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

What if the widget disappears halfway through a request? JavaScript gets a second argument, `{ signal, root, drawn }`. The `AbortSignal` in `signal` tells the effect when nobody is waiting for an answer any more.

`root` is the app's container element. Effects can start before the browser shows the new view, so if you need to measure an element, pass a callback to `drawn`. It runs once the view is in place. For a request that needs no reply, use `ui.tell`.

A price is awkward to squeeze into a single string. Should `1999` mean dollars or cents? Which currency? With `ui.call_json`, we can send a `Price` record and ask for a formatted string in return. Both types need to support `std.Json`.

<!-- code: effects.typed-effect -->

JavaScript receives JSON text and sends JSON text back. Here the browser handles the currency symbol and decimal places.

```js
price: (json) => {
  const { cents, currency } = JSON.parse(json);
  const format = new Intl.NumberFormat("en", { style: "currency", currency });
  return JSON.stringify(format.format(cents / 100));
}
```

Blood can infer both types here. When you need to spell them out, put the reply type first, as in `ui.call_json<str, Price>("price", …)?`. If the reply has the wrong shape, `.Err` tells you where decoding failed. Use `ui.tell_json` for messages that need no reply and `page.answer_json` to supply a reply in a test.

A few details about `mount` are handy when you have several demos on one page. The `app` number goes to your Blood `app` function, so one WebAssembly file can serve them all. Pass `autofocus: false` to keep a field marked `autofocus` from taking focus. When you're done, call `unmount` on the returned object to stop the app and clear its container.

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

The test controls time. After the first click, `waiting` contains `"delay 3000"`. Once we cancel, the list should be empty. To let the next egg cook, we answer the delay ourselves.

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

Here's a coffee counter you can run in a browser or a terminal. See if you can spot anything in `panel` that tells it which one it's running in.

<!-- code: terminal.panel -->

Try the browser version first.

<!-- demo: terminal.panel -->

In a terminal, `concur.terminal` lays the same elements out in character cells and translates key presses and mouse clicks into familiar events. We can even check the layout in a test. `concur.Screen` plays the part that `concur.Page` played in the browser tests. Look for the fourth cup of coffee after we press Enter.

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

Your handlers get first refusal. A key claimed by `on_only` or listed in `ui.key_press` skips its usual action.

Try answering the greeter using just the keyboard. When the text field disappears, focus moves to the button that replaces it. A second press of Enter says goodbye. You don't have to reach for Tab between steps.

### What it looks like

The coffee panel is `30ch` wide, so it takes up 30 columns. Text wraps, blocks stack vertically, and lists and tables keep their structure. Give a button a `width` or `padding` and the entire box becomes clickable. A closed `details` shows just its `summary`, which you can use to toggle it open and shut.

The terminal supports a subset of CSS. You can set colours and bold text, use `display: flex`, and control `width`, `height`, `border`, `padding`, `margin`, `gap`, `text-align` and `white-space`. To pin something to a corner, combine `position: fixed` with `top`, `right`, `bottom` or `left`. Set these in `style` or pass a style sheet in the options.

```blood
concur.terminal.Options { name: "todos", css: ".done { opacity: 0.5 } .board { white-space: pre }" }
```

By default the terminal shows the `alt` text or `aria-label` in place of an image or SVG. It's worth checking how your page reads with just those labels.

If your program draws its own cells, you can reserve room for an image with `d.style("width: 4ch; height: 2em")`. Call `screen.pictures()` to get each picture's position, size, `src`, `alt` and `id`. Before painting a cell, check `screen.shows(picture, x, y)` so you don't paint over a menu in front of it.

### Something behind the page

Let's put a moving sea behind the page. The waves ought to keep rolling even when nobody touches the keyboard. Pass a `Sea` to `run_with` and the terminal calls `tick` with the elapsed time. Each tick draws a new backdrop, one cell at a time.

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

- `ui.fetch` and calls to JavaScript effects return `.Err` in the standard terminal runner.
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
| `poll`, and `update` for signals | no direct equivalent |

Blood also has `watch`, `get` and `update` for wires, `add_keyed` and `memo` for lists, `concur.Page` for tests, and `concur.terminal`.

The last row deserves an explanation. Both `poll` and the signal version of `update` return a signal you can use later. In Blood we run the signal function again on each pass. To pick up where you left off, save the signal's current *value* and use it to initialise a new signal.

### Limits

Some of these restrictions are specific to Blood 0.0.23.

- **Widgets must take [the same steps](#the-same-steps)** as long as the steps return the same things.
- **Loops start their widgets over** with each round, as described [above](#when-a-part-finishes).
- **A function can't call itself from inside one of its own closures.** If you hit `bad_callback` while drawing a tree, move the recursive call into a helper. Here `folder` draws a single entry and `folders` visits its children.

<!-- code: questions.recursion -->
<!-- demo: questions.folders -->

- **Give the compiler a starting type.** In the first event handler, Blood may need `Change.Name(…)` to identify the enum. Once it knows the type, `.Remember(…)` is enough. You can also specify loop types explicitly with `ui.loop_state<Form, Form>(…)`.
- **Numeric literals may need a suffix.** For example, `ui.forever(0i64)` starts the loop with a signed 64-bit integer.
- **Keep the parentheses on calls with no arguments** before a trailing closure, as in `d.on_click() { … }`.

## Questions

### Why the Concur model?

Let's go back to the name field we started with. There's a small luxury in being able to write the greeting on the very next line.

<!-- code: questions.ask -->

By the time we reach `ui.text`, we know we have a name. There's no need to decide how to represent a missing name, or what the greeting should look like while we're waiting for one.

For a single question that saves a little bookkeeping. Now imagine you're at the door with a guest book. Ask each of three guests their name, greet them and wait for a nod before moving on.

<!-- code: questions.ask-three -->
<!-- demo: questions.guest_book -->

Where do we keep track of whose turn it is? In `i`, the loop variable. How do we know whether we're asking for a name or waiting for *Next*? The position of the `?` tells us. All we collect along the way are the names we came for.

That convenience depends on the [replay rule](#the-same-steps). And sometimes there simply isn't a natural order to the conversation. For a page full of controls you can adjust in any order, consider [signals](#signals) or the [Elm architecture](#the-elm-architecture). You can still use a sequence of widgets for the part that asks you to confirm a booking.

### Can I start in the middle of a widget?

Suppose you've ordered coffee and the page reloads before you can pick a size. Can Concur take you straight back to “How much coffee?”

Concur keeps track of your place while the widget runs, but a reload loses that information. To resume an order, we need to save something ourselves.

Give each place worth returning to a name. Here `Stage.Size("Coffee")` tells us both which question to ask and which drink the customer chose. The `next_stage` function takes us from one such point to the next.

<!-- code: questions.checkpoint -->
<!-- demo: questions.order -->

Choose *Coffee* and reload this page before picking a size. You should be back at the size question. Since the stage is an ordinary value, we could also send it to a server or keep the previous stage for a *Back* button. For browser storage we just need to convert it to text and back.

<!-- code: questions.checkpoint-text -->

You get to choose how much to remember. If you're happy to ask about size again, save the drink. The rest of the conversation can stay in the widget.
