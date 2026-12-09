# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: runtime.spec.ts >> Runtime features >> Runtime status shows correctly for different languages
- Location: src/e2e/runtime.spec.ts:21:3

# Error details

```
Test timeout of 30000ms exceeded.
```

# Page snapshot

```yaml
- generic:
  - generic:
    - banner [aria-hidden]:
      - generic:
        - generic:
          - heading [level=1]: Code Visualizer
          - paragraph: Watch JavaScript, Python, C++, Java, Go, Ruby and SQL execute step by step — flowcharts for code, live tables for databases
        - generic:
          - generic: ←
          - generic: /
          - generic: →
          - generic: step
          - generic: space
          - generic: play
          - generic: ⌘↵
          - generic: run
          - generic: "?"
          - generic: help
          - button
          - button
    - main:
      - generic:
        - generic:
          - generic [aria-hidden]:
            - generic: Your code
            - generic:
              - combobox [expanded]:
                - generic: JavaScript
              - combobox:
                - generic: Try an example...
              - button: Auto-detect language
            - generic:
              - generic:
                - generic:
                  - generic:
                    - generic:
                      - generic:
                        - generic: Not Loaded
                        - generic: javascript
                    - generic: v
                  - generic:
                    - generic:
                      - generic: Click to initialize runtime
                      - button: Initialize Runtime
            - generic:
              - button [disabled]
              - button [disabled]
          - generic:
            - generic [aria-hidden]:
              - generic:
                - generic:
                  - button: "1"
                  - button: "2"
                  - button: "3"
                  - button: "4"
                  - button: "5"
                  - button: "6"
                  - button: "7"
                  - button: "8"
                  - button: "9"
                  - button: "10"
                  - button: "11"
                  - button: "12"
                - generic:
                  - textbox:
                    - /placeholder: Paste JavaScript code here...
                    - text: "// Classic FizzBuzz for (let i = 1; i <= 15; i++) { if (i % 15 === 0) { console.log(\"FizzBuzz\"); } else if (i % 3 === 0) { console.log(\"Fizz\"); } else if (i % 5 === 0) { console.log(\"Buzz\"); } else { console.log(i); } }"
            - alert:
              - generic:
                - heading "Line 2" [level=3]
                - generic: ) at line 2
            - button [aria-hidden]: Visualize
            - paragraph [aria-hidden]: Supports let/const, if/else, while/for, functions, arrays, console.log
        - generic [aria-hidden]:
          - generic:
            - generic: Execution flow
            - generic:
              - generic:
                - generic: step
                - generic: decision
                - generic: output
                - generic: loop
                - generic: trail
                - generic:
                  - generic: "7"
                  - text: value
              - generic:
                - button:
                  - generic: LVL 1
                - button
                - button [disabled]
                - button
          - generic:
            - generic:
              - generic:
                - heading [level=2]: Nothing on the canvas yet
                - paragraph: Visualize your code to get a step-by-step flowchart with live variables, memory, call stack and console output.
              - generic:
                - button: Visualize now
                - button: Load an example
              - paragraph: "Tip: press Ctrl/⌘ + Enter to visualize, or ? for shortcuts"
        - generic [aria-hidden]:
          - generic:
            - generic:
              - tablist:
                - tab [selected]: Vars
                - tab: Output
                - tab: Memory
                - tab: Stack
                - tab: Tree
                - tab: Big-O
                - tab: Quiz
                - tab: AI Tutor
                - tab: Progress
                - tab: AI Providers
              - tabpanel:
                - generic:
                  - paragraph: No variables yet. Step through the code to see state.
    - contentinfo [aria-hidden]:
      - generic:
        - generic: Code Visualizer — step-through flowcharts, breakpoints, insights, shareable links & AI tutoring
        - generic: JavaScript & SQL run in your browser. Python, C++ & friends are simulated by AI before visualizing.
  - list
  - button "Open Next.js Dev Tools" [ref=e6] [cursor=pointer]
  - alert
  - listbox [active] [ref=e10]:
    - option "JavaScript" [ref=e11]
    - option "Python" [ref=e15]
    - option "C++" [ref=e18]
    - option "Java" [ref=e21]
    - option "Go" [ref=e24]
    - option "Ruby" [ref=e27]
    - option "SQL" [ref=e30]
```