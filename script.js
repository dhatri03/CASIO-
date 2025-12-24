document.addEventListener('DOMContentLoaded', () => {
    const displayExpr = document.getElementById('display-expression');
    const displayRes = document.getElementById('display-result');
    const modeInd = document.getElementById('mode-ind');
    const shiftInd = document.getElementById('shift-ind');
    const alphaInd = document.getElementById('alpha-ind');
    const modeMenu = document.getElementById('mode-menu');

    // State
    let expression = '';     // Visual expression
    let internalExpr = '';   // MathJS compatible expression
    let lastAns = '0';
    let mode = 'COMP';       // COMP, CMPLX, MAT, etc.
    let angleMode = 'DEG';   // DEG, RAD
    let shift = false;
    let alpha = false;
    let hyp = false;
    let memory = {};         // A, B, C, D, X, Y, M variables

    // Initialize MathJS config
    // We can't easily change global trig mode in MathJS lite, so we append 'deg' units or convert.
    // Strategy: For sin(30), parse as sin(30 deg) if in DEG mode.

    function updateDisplay() {
        // Simple formatting for visual expression
        displayExpr.textContent = expression || '';
        displayRes.textContent = resultToString(currentResult);

        shiftInd.classList.toggle('active', shift);
        alphaInd.classList.toggle('active', alpha);
        modeInd.textContent = mode;

        // Update indicators in top bar (add DEG/RAD element if missing, for now just log it)
        // Ideally we add a DEG/RAD indicator to HTML.
    }

    let currentResult = '';

    // Button Listeners
    document.querySelectorAll('button').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const val = btn.dataset.val;
            const func = btn.dataset.func;
            const key = btn.dataset.key; // Replay keys
            const modeVal = btn.dataset.mode; // Mode menu keys

            // Handle Mode Menu selection
            if (modeVal) {
                setMode(modeVal);
                return;
            }

            // Global Functions (ON, MODE, SHIFT...)
            if (func) {
                handleFunction(func);
                updateDisplay();
                return;
            }

            // If menu is open, close it on other interactions
            if (!modeMenu.classList.contains('hidden') && !modeVal) {
                modeMenu.classList.add('hidden');
            }

            if (val) handleInput(val);
            if (key) handleReplay(key);

            updateDisplay();
        });
    });

    const setupMenu = document.getElementById('setup-menu');

    function handleFunction(func) {
        if (func === 'SHIFT') {
            shift = !shift;
        } else if (func === 'ALPHA') {
            alpha = !alpha;
        } else if (func === 'MODE') {
            if (shift) {
                // Open SETUP menu
                setupMenu.classList.toggle('hidden');
                modeMenu.classList.add('hidden'); // ensure mode menu closed
                shift = false; // consume shift
            } else {
                // Open MODE menu
                modeMenu.classList.toggle('hidden');
                setupMenu.classList.add('hidden');
            }
        } else if (func === 'ON') {
            resetCalculator();
        }
    }

    // Setup Menu Listener
    if (setupMenu) {
        setupMenu.querySelectorAll('button').forEach(btn => {
            btn.addEventListener('click', () => {
                const action = btn.dataset.setup;
                if (action === 'deg') { angleMode = 'DEG'; }
                if (action === 'rad') { angleMode = 'RAD'; }
                if (action === 'gra') { angleMode = 'GRA'; }
                // Fix/Sci/Norm logic could go here

                setupMenu.classList.add('hidden');
                updateDisplay();
            });
        });
    }

    function resetCalculator() {
        expression = '';
        internalExpr = '';
        currentResult = '0';
        shift = false;
        alpha = false;
        // mode = 'COMP'; // Don't reset mode on ON, usually persistent? Or reset? Real calc resets to COMP on hard reset but ON just clears.
        // Let's keep mode persistent for session, but reset on Page Load.

        modeMenu.classList.add('hidden');
        if (setupMenu) setupMenu.classList.add('hidden');
    }

    function updateDisplay() {
        // Simple formatting for visual expression
        displayExpr.textContent = expression || '';
        displayRes.textContent = resultToString(currentResult);

        shiftInd.classList.toggle('active', shift);
        alphaInd.classList.toggle('active', alpha);
        modeInd.textContent = mode;

        // Angle indicator (Create if not exists)
        // We really should have an element for it.
        // Let's try to append valid indicator text if we can find a spot, 
        // or just log it. The user task said "Add visual indicator".
        // Let's append to indicators div if possible.
        let angInd = document.getElementById('angle-ind');
        if (!angInd) {
            const inds = document.querySelector('.indicators');
            if (inds) {
                angInd = document.createElement('span');
                angInd.id = 'angle-ind';
                angInd.className = 'ind';
                inds.appendChild(angInd);
            }
        }
        if (angInd) angInd.textContent = angleMode;
    }


    function handleInput(val) {
        if (val === 'AC') {
            expression = '';
            internalExpr = '';
            currentResult = '0';
            return;
        }
        if (val === 'DEL') {
            expression = expression.slice(0, -1);
            // Internal expr is harder to slice correctly if tokens differ in length.
            // For simplicity in this iteration, we rebuild internal from visual or just slice char by char 
            // (Assuming 1-to-1 mapping for now or simply preventing complex backspace logic yet)
            internalExpr = internalExpr.slice(0, -1);
            return;
        }
        if (val === '=') {
            calculate();
            return;
        }

        let visualAppend = val;
        let internalAppend = val;

        // Custom mappings
        if (val === 'sin') {
            let fn = 'sin'; if (hyp) { fn = 'sinh'; hyp = false; }
            visualAppend = fn + '('; internalAppend = fn + '(';
        }
        if (val === 'cos') {
            let fn = 'cos'; if (hyp) { fn = 'cosh'; hyp = false; }
            visualAppend = fn + '('; internalAppend = fn + '(';
        }
        if (val === 'tan') {
            let fn = 'tan'; if (hyp) { fn = 'tanh'; hyp = false; }
            visualAppend = fn + '('; internalAppend = fn + '(';
        }
        if (val === 'log') { visualAppend = 'log('; internalAppend = 'log10('; } // Casio log is base 10
        if (val === 'ln') { visualAppend = 'ln('; internalAppend = 'log('; }   // Casio ln is natural log
        if (val === 'sqrt') { visualAppend = '√('; internalAppend = 'sqrt('; }
        if (val === 'cube') { visualAppend = '³'; internalAppend = '^3'; }
        if (val === 'recip') { visualAppend = '⁻¹'; internalAppend = '^(-1)'; }
        if (val === 'abs') { visualAppend = 'Abs('; internalAppend = 'abs('; }
        if (val === 'ans') { visualAppend = 'Ans'; internalAppend = lastAns; } // Use value of lastAns
        if (val === 'exp') { visualAppend = 'x10'; internalAppend = '*10^'; }

        // STO logic: If pressed, next key (like A, B, C...) should trigger store.
        // But here we might just map STO to store action if user typed variable?
        // Real Calc: Shift + RCL (STO) -> then Key.
        // Here we have specific STO button? Yes.
        if (val === 'sto') {
            const vName = prompt("Enter Variable Name (A, B, C, X, Y, M):");
            if (vName && /^[A-Z]$/i.test(vName)) {
                memory[vName.toUpperCase()] = parseFloat(currentResult) || 0;
                alert(`Stored ${currentResult} to ${vName.toUpperCase()}`);
                return;
            }
        }

        // ENG logic
        if (val === 'eng') {
            // Basic engineering implementation
            if (currentResult && !isNaN(currentResult)) {
                const num = parseFloat(currentResult);
                currentResult = window.math.format(num, { notation: 'engineering' });
                updateDisplay();
                return;
            }
        }

        // S-D logic
        if (val === 'sd') {
            // Toggle between fraction/decimal if possible.
            // For now, toggle between fixed/exponential or just re-format.
            if (currentResult && !isNaN(currentResult)) {
                const num = parseFloat(currentResult);
                // If currently exponential, switch to fixed, else exponential
                if (currentResult.includes('e')) {
                    currentResult = num.toString();
                } else {
                    currentResult = num.toExponential(4);
                }
                updateDisplay();
                return;
            }
        }

        // CALC logic
        if (val === 'calc') {
            // Evaluates expression, prompting for any variables found in it
            calculate(true); // pass flag to prompt
            return;
        }

        // Hyp logic
        if (val === 'hyp') {
            hyp = !hyp;
            // indicate in UI?
            //  We don't have a HYP indicator in HTML, maybe add one or just alert
            return;
        }

        // Trig unit handling
        // If the function is trig, we might need to inject handling for DEG mode later during parsing 
        // OR we just assume the user types numbers. 
        // Better approach: In `calculate()`, we regex replace `sin(x)` with `sin(x deg)` if x is number.

        expression += visualAppend;
        internalExpr += internalAppend;

        // Reset shift/alpha after one use (usually)
        if (shift) shift = false;
        if (alpha) alpha = false;
    }

    function calculate(isCalc = false) {
        try {
            let exprToEval = internalExpr;

            // Pre-processing
            // 1. Replace × and ÷
            exprToEval = exprToEval.replaceAll('×', '*').replaceAll('÷', '/');

            // 2. Handle Degree Mode for Trig functions
            // Regex to find sin(...), cos(...), tan(...)
            // This is complex because of nested parens. 
            // Simple hack: If angleMode is DEG, append ' deg' to numbers inside trig functions? 
            // MathJS supports `sin(90 deg)`.
            // We can define a custom scope with overridden trig functions?
            // Easier: Use mathematical constants. 
            // If AngleMode == DEG, we can multiply arguments by (pi/180) inside trig functions? 
            // OR use math.evaluate with a scope that overrides sin/cos.

            const degToRad = Math.PI / 180;

            // For this version, let's rely on mathjs unit syntax if possible, 
            // or just use a custom scope for simple cases.
            // A comprehensive parser is needed for robust deg/rad support.
            // Strategy: Define `sin`, `cos`, `tan` in the scope to handle unit conversion.

            const scope = {
                Ans: lastAns,
                ...memory
            };

            if (isCalc) {
                // Find variables in expr (A-Z)
                // specific regex
                const vars = internalExpr.match(/[A-Z,a-z]+/g);
                if (vars) {
                    vars.forEach(v => {
                        // Filter out functions and knowns
                        if (['sin', 'cos', 'tan', 'log', 'ln', 'sqrt', 'abs', 'sinh', 'cosh', 'tanh', 'Ans'].includes(v)) return;
                        // If generic single char variable
                        if (v.length === 1 && /[A-Za-z]/.test(v)) {
                            const val = prompt(`Enter value for ${v}:`, scope[v] || 0);
                            scope[v] = parseFloat(val);
                        }
                    });
                }
            }

            if (angleMode === 'DEG') {
                scope.sin = (x) => Math.sin(x * degToRad);
                scope.cos = (x) => Math.cos(x * degToRad);
                scope.tan = (x) => Math.tan(x * degToRad);
            } else if (angleMode === 'GRA') {
                const graToRad = Math.PI / 200;
                scope.sin = (x) => Math.sin(x * graToRad);
                scope.cos = (x) => Math.cos(x * graToRad);
                scope.tan = (x) => Math.tan(x * graToRad);
            }
            // RAD is default for Math.sin/cos

            if (window.math) {
                const res = window.math.evaluate(exprToEval, scope);

                // Format result
                if (typeof res === 'number') {
                    // limit decimals
                    currentResult = parseFloat(res.toPrecision(10)).toString();
                } else {
                    currentResult = res.toString();
                }

                lastAns = currentResult;
                // result = currentResult; // For display - this was a bug, currentResult is already the display result
            }
        } catch (e) {
            console.error(e);
            currentResult = 'Syntax ERROR';
        }
        updateDisplay();
    }

    function resultToString(res) {
        if (!res) return '';
        return res.toString();
    }

    // Helper for Replay
    function handleReplay(key) {
        console.log('Replay not fully impl:', key);
    }

    function setMode(newMode) {
        mode = newMode;
        modeMenu.classList.add('hidden');
        resetCalculator();
        // Update UI based on mode if needed (e.g., Matrix input screen)
    }

    // Initialize
    resetCalculator();

    // Matrix Wizard Logic
    const matrixWizard = document.getElementById('matrix-wizard');
    const stepSelectMat = document.getElementById('step-select-mat');
    const stepDims = document.getElementById('step-dims');
    const stepInput = document.getElementById('step-input');
    const inputGrid = document.getElementById('matrix-input-grid');

    let wizState = { mat: 'A', rows: 2, cols: 2 };

    if (matrixWizard) {
        // Step 1: Select Matrix
        stepSelectMat.querySelectorAll('button').forEach(btn => {
            btn.addEventListener('click', () => {
                wizState.mat = btn.dataset.mat;
                showStep(stepDims);
            });
        });

        // Step 2: Select Dimensions
        stepDims.querySelectorAll('button').forEach(btn => {
            btn.addEventListener('click', () => {
                const dim = btn.dataset.dim;
                if (dim === 'custom') {
                    // Simple prompt for now
                    const r = prompt("Rows:", "2");
                    const c = prompt("Cols:", "2");
                    wizState.rows = parseInt(r) || 2;
                    wizState.cols = parseInt(c) || 2;
                } else {
                    const parts = dim.split('x');
                    wizState.rows = parseInt(parts[0]);
                    wizState.cols = parseInt(parts[1]);
                }
                renderMatrixInput();
                showStep(stepInput);
            });
        });

        // Step 3: Save
        document.getElementById('btn-save-matrix').addEventListener('click', () => {
            saveMatrix();
            matrixWizard.classList.add('hidden');
            // Switch to Matrix Mode if not already
            if (mode !== 'MATRIX') {
                mode = 'MATRIX';
                modeInd.textContent = mode;
            }
            expression = '';
            internalExpr = '';
            updateDisplay();
        });
    }

    function showStep(step) {
        stepSelectMat.classList.add('hidden');
        stepDims.classList.add('hidden');
        stepInput.classList.add('hidden');
        step.classList.remove('hidden');
    }

    function openMatrixWizard() {
        matrixWizard.classList.remove('hidden');
        showStep(stepSelectMat);
    }

    function renderMatrixInput() {
        inputGrid.innerHTML = '';
        inputGrid.style.gridTemplateColumns = `repeat(${wizState.cols}, 1fr)`;

        for (let r = 0; r < wizState.rows; r++) {
            for (let c = 0; c < wizState.cols; c++) {
                const inp = document.createElement('input');
                inp.type = 'number';
                inp.placeholder = '0';
                inp.dataset.r = r;
                inp.dataset.c = c;
                inputGrid.appendChild(inp);
            }
        }
    }

    function saveMatrix() {
        const inputs = inputGrid.querySelectorAll('input');
        let data = [];
        // MathJS matrix is array of arrays (rows)
        for (let r = 0; r < wizState.rows; r++) {
            let row = [];
            for (let c = 0; c < wizState.cols; c++) {
                const idx = r * wizState.cols + c;
                row.push(parseFloat(inputs[idx].value) || 0);
            }
            data.push(row);
        }

        // Store in memory
        const matName = 'Mat' + wizState.mat;
        if (window.math) {
            memory[matName] = window.math.matrix(data);
            alert(`${matName} saved!`);
        }
    }

    // Hook into handleInput for 'matrix' key
    const originalHandleInput = handleInput;
    handleInput = function (val) {
        if (val === 'matrix') {
            openMatrixWizard();
            return;
        }
        // Logic to insert MatA, MatB etc.
        // We need buttons for MatA, MatB, MatC or a menu
        if (['MatA', 'MatB', 'MatC'].includes(val)) {
            expression += val;
            internalExpr += val;
            return;
        }

        originalHandleInput(val);
    }

    // Equation Wizard Logic
    const eqnWizard = document.getElementById('eqn-wizard');
    const stepEqnType = document.getElementById('step-eqn-type');
    const stepEqnInput = document.getElementById('step-eqn-input');
    const stepEqnResult = document.getElementById('step-eqn-result');
    const eqnInputGrid = document.getElementById('eqn-input-grid');
    const eqnResultDisplay = document.getElementById('eqn-result-display');

    let eqnState = { type: 'quad', vars: [] };

    function openEqnWizard() {
        if (!eqnWizard) return;
        eqnWizard.classList.remove('hidden');
        showEqnStep(stepEqnType);
    }

    function showEqnStep(step) {
        stepEqnType.classList.add('hidden');
        stepEqnInput.classList.add('hidden');
        stepEqnResult.classList.add('hidden');
        step.classList.remove('hidden');
    }

    if (eqnWizard) {
        stepEqnType.querySelectorAll('button').forEach(btn => {
            btn.addEventListener('click', () => {
                eqnState.type = btn.dataset.type;
                renderEqnInput();
                showEqnStep(stepEqnInput);
            });
        });

        document.getElementById('btn-solve-eqn').addEventListener('click', () => {
            solveEquation();
            showEqnStep(stepEqnResult);
        });

        document.getElementById('btn-eqn-back').addEventListener('click', () => {
            openEqnWizard();
        });
    }

    function renderEqnInput() {
        eqnInputGrid.innerHTML = '';
        eqnInputGrid.style.gridTemplateColumns = '1fr 1fr'; // Label + Input

        let fields = [];
        if (eqnState.type === 'quad') fields = ['a', 'b', 'c'];
        if (eqnState.type === 'cubic') fields = ['a', 'b', 'c', 'd'];
        if (eqnState.type === '2var') fields = ['a1', 'b1', 'c1', 'a2', 'b2', 'c2'];
        if (eqnState.type === '3var') fields = ['a1', 'b1', 'c1', 'd1', 'a2', 'b2', 'c2', 'd2', 'a3', 'b3', 'c3', 'd3'];

        fields.forEach(f => {
            const lbl = document.createElement('span');
            lbl.textContent = f + ':';
            lbl.style.color = '#ccc';
            const inp = document.createElement('input');
            inp.type = 'number';
            inp.dataset.var = f;
            eqnInputGrid.appendChild(lbl);
            eqnInputGrid.appendChild(inp);
        });
    }

    function solveEquation() {
        const inputs = eqnInputGrid.querySelectorAll('input');
        let vals = {};
        inputs.forEach(inp => vals[inp.dataset.var] = parseFloat(inp.value) || 0);

        let resText = '';

        try {
            if (eqnState.type === 'quad') {
                // ax^2 + bx + c = 0
                const { a, b, c } = vals;
                const d = b * b - 4 * a * c;
                if (d > 0) {
                    const x1 = (-b + Math.sqrt(d)) / (2 * a);
                    const x2 = (-b - Math.sqrt(d)) / (2 * a);
                    resText = `X1 = ${x1}\nX2 = ${x2}`;
                } else if (d === 0) {
                    const x = -b / (2 * a);
                    resText = `X = ${x}`;
                } else {
                    resText = `No Real Roots`; // Should implement Complex roots if CMPLX mode supported
                }
            }
            else if (eqnState.type === 'cubic') {
                // Very basic placeholder or use mathjs polyRoots?
                // MathJS logic: roots([d, c, b, a]) -> returns array
                if (window.math) {
                    // math.roots expects coeffs in increasing order of power? No, depends.
                    // math.polynomialRoots(coeffs) -> not standard in mathjs lite?
                    // Let's basically use a library or just placeholder for now
                    resText = "Solver Impl Pending\nFor Cubic";
                }
            }
            else if (eqnState.type === '2var') {
                // Cramer's rule or MathJS linear solve
                // a1x + b1y = c1
                // a2x + b2y = c2
                // Matrix form A * X = B
                if (window.math) {
                    const A = [[vals.a1, vals.b1], [vals.a2, vals.b2]];
                    const B = [vals.c1, vals.c2];
                    try {
                        const X = window.math.lusolve(A, B); // lusolve returns matrix
                        // X is [[x], [y]]
                        resText = `X = ${X[0][0]}\nY = ${X[1][0]}`;
                    } catch (e) { resText = "Infinite/No Sol"; }
                }
            }
            else if (eqnState.type === '3var') {
                if (window.math) {
                    const A = [
                        [vals.a1, vals.b1, vals.c1],
                        [vals.a2, vals.b2, vals.c2],
                        [vals.a3, vals.b3, vals.c3]
                    ];
                    const B = [vals.d1, vals.d2, vals.d3];
                    try {
                        const X = window.math.lusolve(A, B);
                        resText = `X=${X[0][0]}\nY=${X[1][0]}\nZ=${X[2][0]}`;
                    } catch (e) { resText = "Infinite/No Sol"; }
                }
            }
        } catch (e) {
            resText = "Error";
        }
        eqnResultDisplay.textContent = resText;
    }

    // Hook setMode for EQN
    const originalSetMode = setMode;
    setMode = function (newMode) {
        originalSetMode(newMode);
        if (newMode === 'EQN') {
            openEqnWizard();
        }
    }

    // Integration Wizard Logic
    const intWizard = document.getElementById('int-wizard');
    const stepIntInput = document.getElementById('step-int-input');
    const stepIntResult = document.getElementById('step-int-result');
    const funcInput = document.getElementById('int-func');
    const lowerInput = document.getElementById('int-lower');
    const upperInput = document.getElementById('int-upper');
    const intResultDisplay = document.getElementById('int-result-display');

    function openIntWizard() {
        if (!intWizard) return;
        intWizard.classList.remove('hidden');
        stepIntInput.classList.remove('hidden');
        stepIntResult.classList.add('hidden');
    }

    if (intWizard) {
        document.getElementById('btn-calc-int').addEventListener('click', () => {
            const fStr = funcInput.value;
            const a = parseFloat(lowerInput.value);
            const b = parseFloat(upperInput.value);

            if (!fStr || isNaN(a) || isNaN(b)) {
                alert("Invalid Input");
                return;
            }

            try {
                // Numerical Integration using Simpson's Rule
                // N steps
                const N = 100;
                const h = (b - a) / N;

                // Compile function
                if (window.math) {
                    const fNode = window.math.parse(fStr);
                    const fCode = fNode.compile(); // returns { evaluate: (scope) => val }

                    let sum = fCode.evaluate({ x: a }) + fCode.evaluate({ x: b });

                    for (let i = 1; i < N; i++) {
                        const x = a + i * h;
                        const val = fCode.evaluate({ x: x });
                        if (i % 2 === 0) sum += 2 * val;
                        else sum += 4 * val;
                    }

                    const res = (h / 3) * sum;
                    intResultDisplay.textContent = res.toFixed(6);

                    stepIntInput.classList.add('hidden');
                    stepIntResult.classList.remove('hidden');
                }
            } catch (e) {
                intResultDisplay.textContent = "Error";
                stepIntInput.classList.add('hidden');
                stepIntResult.classList.remove('hidden');
            }
        });

        document.getElementById('btn-int-back').addEventListener('click', () => {
            stepIntResult.classList.add('hidden');
            stepIntInput.classList.remove('hidden');
        });
    }

    // Hook handleInput for integral key
    const prevHandleInput = handleInput;
    handleInput = function (val) {
        if (val === 'integral') {
            openIntWizard();
            return;
        }
        prevHandleInput(val);
    }
    // Hook setMode for TABLE
    const originalSetMode2 = setMode;
    setMode = function (newMode) {
        // chain previous hooks? We constructed specific closures. 
        // Better to re-wrap or just ensure we check all.
        // The previous setMode was 'originalSetMode' wrapped.

        // Let's just do robust check.
        // We need to call the previously defined one to handle EQN etc.
        originalSetMode2(newMode);

        if (newMode === 'TABLE') {
            openTableWizard();
        }
    }

    // Table Wizard Logic
    const tableWizard = document.getElementById('table-wizard');
    const stepTableInput = document.getElementById('step-table-input');
    const stepTableResult = document.getElementById('step-table-result');
    const tableFuncInput = document.getElementById('table-func');
    const tableStart = document.getElementById('table-start');
    const tableEnd = document.getElementById('table-end');
    const tableStep = document.getElementById('table-step');
    const tableResultDisplay = document.getElementById('table-result-display');

    function openTableWizard() {
        if (!tableWizard) return;
        tableWizard.classList.remove('hidden');
        stepTableInput.classList.remove('hidden');
        stepTableResult.classList.add('hidden');
    }

    if (tableWizard) {
        document.getElementById('btn-calc-table').addEventListener('click', () => {
            const fStr = tableFuncInput.value;
            let start = parseFloat(tableStart.value);
            let end = parseFloat(tableEnd.value);
            let step = parseFloat(tableStep.value);

            if (!fStr || isNaN(start) || isNaN(end) || isNaN(step) || step === 0) {
                alert("Invalid Input");
                return;
            }

            // Prevent infinite loops / too many steps
            const maxSteps = 50;
            if (Math.abs((end - start) / step) > maxSteps) {
                alert("Too many steps (max 50)");
                return;
            }

            try {
                if (window.math) {
                    const fNode = window.math.parse(fStr);
                    const fCode = fNode.compile();

                    tableResultDisplay.innerHTML = '';

                    // Generate points
                    // Handle float precision issues slightly
                    for (let x = start; (step > 0 ? x <= end : x >= end); x += step) {
                        const y = fCode.evaluate({ x: x, X: x }); // Support x and X

                        const cellX = document.createElement('div');
                        cellX.textContent = parseFloat(x.toFixed(4));
                        cellX.style.border = '1px solid #555';
                        cellX.style.padding = '2px';

                        const cellY = document.createElement('div');
                        cellY.textContent = parseFloat(y.toFixed(4));
                        cellY.style.border = '1px solid #555';
                        cellY.style.padding = '2px';

                        tableResultDisplay.appendChild(cellX);
                        tableResultDisplay.appendChild(cellY);
                    }

                    stepTableInput.classList.add('hidden');
                    stepTableResult.classList.remove('hidden');
                }
            } catch (e) {
                alert("Syntax Error in Function");
            }
        });

        document.getElementById('btn-table-back').addEventListener('click', () => {
            // If AC pressed in result, go back to setup or exit? Real Casio exits.
            // We'll go back to setup for convenience.
            stepTableResult.classList.add('hidden');
            stepTableInput.classList.remove('hidden');
        });
    }

});

