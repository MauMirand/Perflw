/* The puzzles of the coding lab (ADR-034). Data only, used by the page, by the main process (which ids exist) and by the tests, which run
   every solution. Written by hand: nothing here comes from a model.

   kind   world  the code moves Rondo over a small map   (S start, facing right; G flag; * star; . floor; # wall)
          print  the code prints lines or makes a function
          page   the code brings a small page to life; `html` is that page
   mode   write  start from a few lines;  fix  find what is wrong;  order  put blocks in order (`blocks` is the right order, `extra` belongs nowhere)
   learned  one sentence for when it is solved;  words  code to put in with a click, `|` is where the cursor goes
   checks { say, test }         an expression that has to be true
          { say, call, gives }  a call and what it has to give back
          { say, uses }         words that the code has to use: a pattern, looked for outside of comments and texts */
(function (root) {
  'use strict';
  const FLAG = { say: 'Rondo stands at the flag', test: 'world.atFlag()' };
  const STARS = { say: 'Every star is picked up', test: 'world.starsLeft() === 0' };

  const GROUPS = [
    { title: 'Move Rondo', about: 'Steps, turns, loops and decisions', won: 'You can steer with loops and decisions', puzzles: [
      { id: 'first-steps', kind: 'world', mode: 'write', title: 'Take the first steps',
        task: ['Your code moves Rondo. Each `move();` is one step forward.', 'Bring Rondo to the flag, then press Run.'],
        map: ['S..G'], code: 'move();\n', solution: 'move();\nmove();\nmove();\n', checks: [FLAG],
        learned: "Code runs from top to bottom, one line after the other.", words: ["move();"], hints: ['Count the tiles between Rondo and the flag, and the tile with the flag too.', 'Write `move();` on a new line for every step. The first one is there already.'] },
      { id: 'the-corner', kind: 'world', mode: 'write', title: 'Go around the corner',
        task: ['`turnRight();` and `turnLeft();` turn Rondo on the spot. They do not take a step.', 'Go around the corner to the flag.'],
        map: ['S..', '##.', '##G'], code: 'move();\nmove();\n', solution: 'move();\nmove();\nturnRight();\nmove();\nmove();\n', checks: [FLAG],
        learned: "Turning and walking are two different things. Code does exactly what it says, nothing more.", words: ["move();", "turnRight();", "turnLeft();"], hints: ['After two steps Rondo stands in the corner and still looks to the right.', 'Rondo has to look down first. That is a turn to its right.'] },
      { id: 'pick-the-star', kind: 'world', mode: 'order', title: 'Pick up the star',
        task: ['`pickStar();` picks up the star under Rondo.', 'Put the blocks in order. One block does not belong.'],
        map: ['S.*.', '###.', '###G'], blocks: ['move();\nmove();', 'pickStar();', 'move();', 'turnRight();', 'move();\nmove();'], extra: ['turnLeft();'], checks: [STARS, FLAG],
        learned: "The same lines in another order are another program.", hints: ['Rondo can only pick up a star while it stands on it.', 'The star is two steps away. The corner is one step after it.'] },
      { id: 'say-it-once', kind: 'world', mode: 'write', title: 'Say it once with a loop',
        task: ['Nine steps would be nine lines. A loop repeats its lines for you.', '`for (let i = 0; i < 3; i++) { … }` repeats three times. Make it reach the flag.'],
        map: ['S........G'], code: 'for (let i = 0; i < 3; i++) {\n  move();\n}\n', solution: 'for (let i = 0; i < 9; i++) {\n  move();\n}\n', checks: [FLAG, { say: 'A loop does the walking', uses: '\\b(for|while)\\b' }],
        learned: "A loop repeats its lines, so nine steps need only one move.", words: ["move();", "for (let i = 0; i < 3; i++) {\n  |\n}"], hints: ['Press Run first and watch how far three steps bring Rondo.', 'The number after `<` says how often the loop repeats.'] },
      { id: 'one-step-short', kind: 'world', mode: 'fix', title: 'Fix the loop that stops early',
        task: ['This code should reach the flag, but Rondo turns too soon and hits the wall.', 'Find the mistake. One small change is enough.'],
        map: ['S.....', '#####.', '#####.', '#####G'], code: 'for (let step = 1; step < 5; step++) {\n  move();\n}\nturnRight();\nmove();\nmove();\nmove();\n', solution: 'for (let step = 1; step <= 5; step++) {\n  move();\n}\nturnRight();\nmove();\nmove();\nmove();\n', checks: [FLAG],
        learned: "Off by one is the most common mistake in loops. Even professionals make it.", words: ["move();", "turnRight();"], hints: ['Count the steps before the turn. The corner is five steps away.', '`step` begins at 1 and the loop goes on while it is smaller than 5. So it runs for 1, 2, 3 and 4.'] },
      { id: 'until-the-wall', kind: 'world', mode: 'write', title: 'Walk until the wall',
        task: ['`while (…) { … }` repeats as long as something is true. `wallAhead()` is true when Rondo looks at a wall. `!` means not.', 'Walk to the wall, turn, and walk to the next wall. Do not count the steps.'],
        map: ['S......', '######.', '######.', '######G'], code: 'while (!wallAhead()) {\n  \n}\n', solution: 'while (!wallAhead()) {\n  move();\n}\nturnRight();\nwhile (!wallAhead()) {\n  move();\n}\n', checks: [FLAG, { say: 'A while loop looks for the wall', uses: '\\bwhile\\b' }],
        learned: "A while loop works for a way of any length. It asks before every step.", words: ["move();", "turnRight();", "while (!wallAhead()) {\n  |\n}"], hints: ['The loop is still empty. What should Rondo do while there is no wall?', 'After the first loop turn right, then write the same loop again.'] },
      { id: 'only-if-a-star', kind: 'world', mode: 'write', title: 'Look before you pick',
        task: ['Rondo stumbles when it picks where no star is. `starHere()` is true on a star.', 'Use `if (…) { … }` to pick up all the stars on the way to the flag.'],
        map: ['S.*.**..G'], code: 'for (let i = 0; i < 8; i++) {\n  move();\n  \n}\n', solution: 'for (let i = 0; i < 8; i++) {\n  move();\n  if (starHere()) {\n    pickStar();\n  }\n}\n', checks: [STARS, FLAG, { say: 'An if decides when to pick', uses: '\\bif\\b' }],
        learned: "An if lets code look first and then decide.", words: ["move();", "pickStar();", "if (starHere()) {\n  |\n}"], hints: ['The question has to be asked after every step, so it belongs inside the loop.', 'Put `starHere()` between the round brackets of the if, and `pickStar();` between its curly ones.'] },
    ] },
    { title: 'Words and numbers', about: 'Variables, functions and lists', won: 'You can calculate with functions and lists', puzzles: [
      { id: 'say-hello', kind: 'print', mode: 'write', title: 'Say hello',
        task: ['A variable keeps a value under a name. `console.log(…)` prints it.', 'Put your own name between the quotes. Then print `Hello, ` with your name and a `!` after it.'],
        code: 'let name = "";\n\nconsole.log("Hello, ");\n', solution: 'let name = "Ana";\n\nconsole.log("Hello, " + name + "!");\n', checks: [{ say: 'name holds your name', test: 'typeof name === "string" && name.trim() !== ""' }, { say: 'It prints Hello, your name and !', test: 'name.trim() !== "" && printed.includes("Hello, " + name + "!")' }, { say: 'The line uses the variable', uses: 'log\\([^)]*\\bname\\b|\\$\\{\\s*name' }],
        learned: "A variable keeps a value, and + puts texts together.", words: ["console.log(|);", "name"], hints: ['`+` puts texts together: `"a" + "b"` gives `"ab"`.', 'Inside the brackets go three parts: the text `"Hello, "`, the variable without quotes, and `"!"`.'] },
      { id: 'wrong-price', kind: 'print', mode: 'fix', title: 'Fix the wrong total',
        task: ['Lunch is 50 and the ride is 20, but this prints 5020.', 'Make it print 70.'],
        code: 'let lunch = "50";\nlet ride = 20;\n\nconsole.log(lunch + ride);\n', solution: 'let lunch = 50;\nlet ride = 20;\n\nconsole.log(lunch + ride);\n', checks: [{ say: 'It prints 70', test: 'printed.length === 1 && printed[0] === "70"' }, { say: 'It still adds lunch and ride', uses: '\\blunch\\b[^;\\n]*\\+[^;\\n]*\\bride\\b|\\bride\\b[^;\\n]*\\+[^;\\n]*\\blunch\\b' }],
        learned: "\"50\" is a text and 50 is a number. + treats them differently.", hints: ['Look at both numbers. One of them is written differently.', 'What stands between quotes is a text. `+` puts texts together, but adds numbers.'] },
      { id: 'make-a-function', kind: 'print', mode: 'write', title: 'Make your own function',
        task: ['A function takes values in and gives one back with `return`.', 'Finish `area`, so that it gives the area of a room: width times height.'],
        code: 'function area(width, height) {\n  \n}\n\nconsole.log(area(3, 4));\n', solution: 'function area(width, height) {\n  return width * height;\n}\n\nconsole.log(area(3, 4));\n', checks: [{ say: 'area(3, 4) gives 12', call: 'area(3, 4)', gives: 12 }, { say: 'area(10, 5) gives 50', call: 'area(10, 5)', gives: 50 }],
        learned: "A function is a small machine: values go in, one comes out with return.", words: ["return |;", "width", "height"], hints: ['`*` multiplies two numbers.', 'Without `return` a function gives back `undefined`.'] },
      { id: 'pass-or-not', kind: 'print', mode: 'write', title: 'Passed or not',
        task: ['Code can choose: `if (…) { … } else { … }`.', 'Finish `result`. From 75 points it gives `"Passed"`, below that `"Try again"`.'],
        code: 'function result(score) {\n  if (score > 75) {\n    return "Passed";\n  }\n}\n\nconsole.log(result(80));\n', solution: 'function result(score) {\n  if (score >= 75) {\n    return "Passed";\n  } else {\n    return "Try again";\n  }\n}\n\nconsole.log(result(80));\n', checks: [{ say: '80 points: Passed', call: 'result(80)', gives: 'Passed' }, { say: '40 points: Try again', call: 'result(40)', gives: 'Try again' }, { say: 'Exactly 75 points: Passed', call: 'result(75)', gives: 'Passed' }],
        learned: "Always try the value right at the border. That is where mistakes hide.", words: ["if (|) {\n  \n}", "else {\n  |\n}", "return |;"], hints: ['What does the function give back for 40 points now? Nothing says so yet.', '`>` means more than. `>=` means the same or more.'] },
      { id: 'add-them-up', kind: 'print', mode: 'write', title: 'Add up a list',
        task: ['A list holds many values: `[20, 35, 15]`. `for (const price of prices)` takes them one after the other.', 'Finish `total`, so that it gives the sum of all prices.'],
        code: 'function total(prices) {\n  let sum = 0;\n  for (const price of prices) {\n    \n  }\n  return sum;\n}\n\nconsole.log(total([20, 35, 15]));\n', solution: 'function total(prices) {\n  let sum = 0;\n  for (const price of prices) {\n    sum = sum + price;\n  }\n  return sum;\n}\n\nconsole.log(total([20, 35, 15]));\n', checks: [{ say: 'The three prices give 70', call: 'total([20, 35, 15])', gives: 70 }, { say: 'Another list works too', call: 'total([5, 5, 5, 5])', gives: 20 }, { say: 'An empty list gives 0', call: 'total([])', gives: 0 }],
        learned: "Begin with 0 and add one after the other. That pattern sums up any list.", words: ["sum", "price", "sum = |;"], hints: ['`sum` begins at 0. Every price has to make it bigger.', 'The new `sum` is the old `sum` plus `price`.'] },
      { id: 'find-the-largest', kind: 'print', mode: 'order', title: 'Find the largest number',
        task: ['Build a function that gives back the largest number of a list.', 'Put the lines in order.'],
        blocks: ['function largest(numbers) {', '  let best = numbers[0];', '  for (const n of numbers) {', '    if (n > best) best = n;', '  }', '  return best;', '}'], extra: [], checks: [{ say: 'The largest of 3, 9 and 4 is 9', call: 'largest([3, 9, 4])', gives: 9 }, { say: 'It works below zero too', call: 'largest([-5, -2, -8])', gives: -2 }],
        learned: "Keep the best one so far and compare it with the rest.", hints: ['Begin with the first number as the best one so far. Then compare it with every other.', 'The answer goes out after the loop is closed, or the function stops at the first number.'] },
    ] },
    { title: 'Build something real', about: 'Buttons, fields and lists on a page', won: 'You can build pages that work', puzzles: [
      { id: 'click-counter', kind: 'page', mode: 'write', title: 'A button that counts',
        task: ['This is a real page, and your code runs it. The function inside `addEventListener` runs at every click.', 'Make the number go up by one. `number.textContent = …` changes what the page shows.'],
        html: '<h1 id="count">0</h1><button id="add">Add one</button>', code: 'const number = document.querySelector("#count");\nconst button = document.querySelector("#add");\nlet count = 0;\n\nbutton.addEventListener("click", () => {\n  \n});\n', solution: 'const number = document.querySelector("#count");\nconst button = document.querySelector("#add");\nlet count = 0;\n\nbutton.addEventListener("click", () => {\n  count = count + 1;\n  number.textContent = count;\n});\n',
        checks: [{ say: 'It begins at 0', test: 'read("#count") === "0"' }, { say: 'One click shows 1', test: '(press("#add"), read("#count") === "1")' }, { say: 'Two more clicks show 3', test: '(press("#add"), press("#add"), read("#count") === "3")' }],
        learned: "Pages wait for something to happen. addEventListener says what to do then.", words: ["count = |;", "number.textContent = |;"], hints: ['Two things happen at a click: `count` gets bigger, and the page shows it.', 'First `count = count + 1;`, then put `count` into `number.textContent`.'] },
      { id: 'split-the-bill', kind: 'page', mode: 'write', title: 'Split the bill',
        task: ['Friends share a bill. At a click, show what each of them pays.', 'What somebody types is a text. `Number(…)` makes a number of it.'],
        html: '<label>Bill <input id="bill" type="number" value="300"></label><label>Friends <input id="friends" type="number" value="4"></label><button id="split">Split</button><p>Each pays <b id="each">?</b></p>', code: 'const bill = document.querySelector("#bill");\nconst friends = document.querySelector("#friends");\nconst each = document.querySelector("#each");\nconst button = document.querySelector("#split");\n\nbutton.addEventListener("click", () => {\n  const amount = Number(bill.value);\n  \n});\n', solution: 'const bill = document.querySelector("#bill");\nconst friends = document.querySelector("#friends");\nconst each = document.querySelector("#each");\nconst button = document.querySelector("#split");\n\nbutton.addEventListener("click", () => {\n  const amount = Number(bill.value);\n  const people = Number(friends.value);\n  each.textContent = amount / people;\n});\n',
        checks: [{ say: '300 for 4 friends: 75', test: '(type("#bill", "300"), type("#friends", "4"), press("#split"), Number(read("#each")) === 75)' }, { say: '90 for 2 friends: 45', test: '(type("#bill", "90"), type("#friends", "2"), press("#split"), Number(read("#each")) === 45)' }],
        learned: "What comes out of a field is a text until you make a number of it.", words: ["Number(|)", "friends.value", "each.textContent = |;"], hints: ['Read the number of friends the same way as the bill.', '`/` divides. Put the answer into `each.textContent`.'] },
      { id: 'to-do-list', kind: 'page', mode: 'write', title: 'Your own list of skills',
        task: ['You can code with loops now, so that is on the list. Make the button add the next skill you type, then empty the field.', 'Nothing typed? Then nothing is added.'],
        html: '<p>What I can code with</p><input id="task" placeholder="A new skill"><button id="add">Add</button><ul id="list"><li>Loops</li></ul>', code: 'const task = document.querySelector("#task");\nconst list = document.querySelector("#list");\nconst button = document.querySelector("#add");\n\nbutton.addEventListener("click", () => {\n  const item = document.createElement("li");\n  item.textContent = task.value;\n  \n});\n', solution: 'const task = document.querySelector("#task");\nconst list = document.querySelector("#list");\nconst button = document.querySelector("#add");\n\nbutton.addEventListener("click", () => {\n  if (task.value === "") return;\n  const item = document.createElement("li");\n  item.textContent = task.value;\n  list.append(item);\n  task.value = "";\n});\n',
        checks: [{ say: 'A new skill lands in the list', test: '(type("#task", "Functions"), press("#add"), read("#list li:nth-child(2)") === "Functions")' }, { say: 'The field is empty again', test: 'document.querySelectorAll("#list li").length > 1 && document.querySelector("#task").value === ""' }, { say: 'An empty field adds nothing', test: '(() => { const n = document.querySelectorAll("#list li").length; type("#task", ""); press("#add"); return n > 1 && document.querySelectorAll("#list li").length === n; })()' }],
        learned: "You read a field, made an element and put it on the page. Apps are built like this.", words: ["list.append(|);", "task.value", "if (|) return;"], hints: ['The item is made, but it is not on the page yet. `list.append(item);` puts it there.', 'At the very start: `if (task.value === "") return;` leaves the function when nothing was typed. At the end: `task.value = "";`.'] },
    ] },
  ];
  /* Nothing to solve here: a world and a page to try things out. They have no checks and are not counted. */
  const FREE = [
    { id: 'free-world', kind: 'world', mode: 'write', free: true, title: 'A world to roam', task: ['No task here. Send Rondo wherever you like, or try to pick up all five stars in as few lines as you can.'], checks: [], hints: [], map: ['S..*....', '.##..#*.', '...*.#..', '.#.....#', '..*.#*.G'], code: 'move();\nmove();\nmove();\npickStar();\n', words: ['move();', 'turnRight();', 'turnLeft();', 'pickStar();', 'for (let i = 0; i < 3; i++) {\n  |\n}', 'while (!wallAhead()) {\n  |\n}', 'if (starHere()) {\n  |\n}'] },
    { id: 'free-page', kind: 'page', mode: 'write', free: true, title: 'A page of your own', task: ['An almost empty page. Change the words, the colors, what the button does. Break it and fix it again.'], checks: [], hints: [], html: '<h1 id="title">Hello</h1><button id="go">Press me</button><p id="text"></p>', code: 'const title = document.querySelector("#title");\nconst text = document.querySelector("#text");\nconst button = document.querySelector("#go");\n\nbutton.addEventListener("click", () => {\n  title.style.color = "orange";\n  text.textContent = "You did it.";\n});\n', words: ['title.textContent = |;', 'title.style.color = "|";', 'text.textContent = |;', 'if (|) {\n  \n}', 'Math.random()'] },
  ];
  const ALL = GROUPS.flatMap((g, k) => g.puzzles.map((p, i) => ({ ...p, group: g.title, groupAt: k, n: i + 1, of: g.puzzles.length })));
  const EVERY = [...ALL, ...FREE.map(p => ({ ...p, group: 'Free play' }))];
  const api = Object.freeze({ GROUPS, ALL, FREE, EVERY, solutionOf: p => p.solution || p.blocks.join('\n') });
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PerflwLabPuzzles = api;
})(typeof window === 'undefined' ? globalThis : window);
