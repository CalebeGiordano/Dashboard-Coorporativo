(function () {
    "use strict";

    const charts = {};
    const CHART_BORDER = "#0a1520";
    const AXIS_GRID = "rgba(0, 247, 255, 0.12)";
    const AXIS_TICK = "rgba(255, 255, 255, 0.68)";
    const LEGEND_COLOR = "rgba(255, 255, 255, 0.72)";

    const QUEUE_LABELS = [
        "DETRAN",
        "POLÍCIA CIVIL",
        "CPTM",
        "SAÚDE",
        "PREFEITURA",
        "INST. FINANCEIRA",
        "JUDICIÁRIO",
        "OUTROS",
    ];

    const WEEK_COLORS = [
        "#bf5fff",
        "#00ccff",
        "#00ffaa",
        "#ffaa00",
        "#ff4488",
        "#00f7ff",
        "#ff00aa",
        "#88ff00",
    ];

    const QUEUE_MAP = {
        all: null,
        detran: 0,
        civil: 1,
        cptm: 2,
        saude: 3,
    };

    var state = {
        recebidas: 543,
        atendidas: 532,
        fila: 0,
        emAtend: 10,
        abandon: 4,
        desist: 7,
        tmaSec: 381,
        tmeSec: 18,
        nivel: 99,
        ligRecv: 584,
        ligAns: 573,
        ligDes: 7,
        ligAbn: 4,
        aproveit: 99.3,
        ansTotal: 573,
        ansUnder30: 96.7,
        abTotal: 11,
        abUnder30: 63.6,
        status: [48, 32, 15, 5],
        tmaDept: [6.2, 5.8, 7.1, 4.9, 6.5],
        tmaDeptLabels: [
            "DETRAN",
            "INST. FINANCEIRA",
            "ATEND. SAÚDE",
            "CPTM",
            "POLÍCIA CIVIL",
        ],
        tmaQueue: [5.2, 6.8, 5.5, 7.2, 4.8, 6.1],
        tmeQueue: [0.35, 0.42, 0.28, 0.51, 0.22, 0.38],
        weeklySnapshot: null,
        queueLabels: [
            "CPTM",
            "DETRAN",
            "POLÍCIA CIVIL",
            "SAÚDE",
            "PREFEITURA",
            "FINANCEIRA",
        ],
        operators: [],
        alerts: [],
        autoTimer: null,
        focusMode: false,
    };

    var alertIdSeq = 1;

    function randInt(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    function clamp(n, min, max) {
        return Math.max(min, Math.min(max, n));
    }

    function pad2(n) {
        return String(n).padStart(2, "0");
    }

    function formatHMS(totalSec) {
        var h = Math.floor(totalSec / 3600);
        var m = Math.floor((totalSec % 3600) / 60);
        var s = totalSec % 60;
        return pad2(h) + ":" + pad2(m) + ":" + pad2(s);
    }

    function checkAuth() {
        if (localStorage.getItem("g4fLoggedIn") !== "true") {
            window.location.href = "index.html";
            return false;
        }
        var raw = localStorage.getItem("g4f_user") || "Operador";
        var name = formatDisplayName(raw);
        var el = document.getElementById("userGreeting");
        if (el) {
            el.innerHTML =
                "Olá, <strong>" +
                escapeHtml(name) +
                "</strong> <span style='opacity:.85'>(Bem vindo(a) de volta!)</span>";
        }
        return true;
    }

    function escapeHtml(s) {
        var d = document.createElement("div");
        d.textContent = s;
        return d.innerHTML;
    }

    function formatDisplayName(s) {
        if (!s || !String(s).trim()) return "Operador";
        return String(s)
            .trim()
            .split(/[\s_]+/)
            .map(function (w) {
                return w.length
                    ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
                    : "";
            })
            .join(" ");
    }

    function showToast(msg) {
        var c = document.getElementById("toastContainer");
        if (!c) return;
        var t = document.createElement("div");
        t.className = "toast";
        t.textContent = msg;
        c.appendChild(t);
        setTimeout(function () {
            t.remove();
        }, 2800);
    }

    var modalCallback = null;

    function openModal(message, onConfirm) {
        document.getElementById("modalMessage").textContent = message;
        modalCallback = onConfirm;
        document.getElementById("confirmModal").classList.add("active");
    }

    function closeModal() {
        document.getElementById("confirmModal").classList.remove("active");
        modalCallback = null;
    }

    function confirmModal() {
        if (typeof modalCallback === "function") modalCallback();
        closeModal();
    }

    window.dashboardConfirmLogout = function () {
        openModal("Deseja sair do sistema?", function () {
            localStorage.removeItem("g4fLoggedIn");
            localStorage.removeItem("g4f_user");
            localStorage.removeItem("g4f_login_time");
            window.location.href = "index.html";
        });
    };

    Chart.defaults.font.family = "'Roboto', 'Orbitron', sans-serif";
    Chart.defaults.color = AXIS_TICK;
    Chart.defaults.borderColor = AXIS_GRID;

    function legendBottom() {
        return {
            position: "bottom",
            labels: {
                boxWidth: 11,
                padding: 8,
                font: { size: 10 },
                color: LEGEND_COLOR,
            },
        };
    }

    function initParticles() {
        if (typeof particlesJS === "undefined") return;
        particlesJS("particles-js", {
            particles: {
                number: {
                    value: 52,
                    density: { enable: true, value_area: 900 },
                },
                color: { value: ["#00f7ff", "#00ffaa", "#ff00aa"] },
                shape: { type: "circle" },
                opacity: { value: 0.42, random: true },
                size: { value: 2.2, random: true },
                line_linked: {
                    enable: true,
                    distance: 145,
                    color: "#00f7ff",
                    opacity: 0.1,
                    width: 1,
                },
                move: {
                    enable: true,
                    speed: 1.1,
                    direction: "none",
                    random: true,
                    straight: false,
                    out_mode: "out",
                },
            },
            interactivity: {
                detect_on: "canvas",
                events: {
                    onhover: { enable: true, mode: "grab" },
                    onclick: { enable: false },
                },
            },
            retina_detect: true,
        });
    }

    function initStatusPie() {
        var ctx = document.getElementById("chartStatus");
        if (!ctx) return;
        charts.status = new Chart(ctx, {
            type: "pie",
            data: {
                labels: [
                    "Ramais disponíveis",
                    "Em atendimento",
                    "Em pausa",
                    "Tocando",
                ],
                datasets: [
                    {
                        data: state.status.slice(),
                        backgroundColor: [
                            "#00ff88",
                            "#ffdd00",
                            "#ffaa00",
                            "#00ccff",
                        ],
                        borderWidth: 2,
                        borderColor: CHART_BORDER,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: legendBottom() },
            },
        });
    }

    function initTmaDeptBar() {
        var ctx = document.getElementById("chartTmaDept");
        if (!ctx) return;
        charts.tmaDept = new Chart(ctx, {
            type: "bar",
            data: {
                labels: state.tmaDeptLabels.slice(),
                datasets: [
                    {
                        label: "TMA (min)",
                        data: state.tmaDept.slice(),
                        backgroundColor: [
                            "#bf5fff",
                            "#00ccff",
                            "#00ffaa",
                            "#ffaa00",
                            "#ff4488",
                        ],
                        borderRadius: 4,
                        borderWidth: 0,
                    },
                ],
            },
            options: {
                indexAxis: "y",
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: {
                        beginAtZero: true,
                        grid: { color: AXIS_GRID },
                        ticks: { color: AXIS_TICK },
                    },
                    y: {
                        grid: { display: false },
                        ticks: { color: AXIS_TICK },
                    },
                },
            },
        });
    }

    function initDonutAnswered() {
        var ctx = document.getElementById("chartDonutAnswered");
        if (!ctx) return;
        charts.donutAns = new Chart(ctx, {
            type: "doughnut",
            data: {
                labels: ["Atendidas em até 30s", "Atendidas após 30s"],
                datasets: [
                    {
                        data: [
                            state.ansUnder30,
                            Math.max(0.1, 100 - state.ansUnder30),
                        ],
                        backgroundColor: ["#00ff88", "#ff4488"],
                        borderWidth: 2,
                        borderColor: CHART_BORDER,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "68%",
                plugins: { legend: legendBottom() },
            },
        });
    }

    function initDonutAbandoned() {
        var ctx = document.getElementById("chartDonutAbandoned");
        if (!ctx) return;
        charts.donutAb = new Chart(ctx, {
            type: "doughnut",
            data: {
                labels: ["Abandonadas em até 30s", "Abandonadas após 30s"],
                datasets: [
                    {
                        data: [
                            state.abUnder30,
                            Math.max(0.1, 100 - state.abUnder30),
                        ],
                        backgroundColor: ["#00ffaa", "#ff4488"],
                        borderWidth: 2,
                        borderColor: CHART_BORDER,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: "68%",
                plugins: { legend: legendBottom() },
            },
        });
    }

    function initQueueBars() {
        var scaleX = {
            beginAtZero: true,
            grid: { color: AXIS_GRID },
            ticks: { color: AXIS_TICK },
            title: {
                display: true,
                text: "Minutos",
                color: AXIS_TICK,
                font: { size: 11, family: "'Orbitron', sans-serif" },
            },
        };
        var scaleY = {
            grid: { display: false },
            ticks: { color: AXIS_TICK },
        };

        var ctxTma = document.getElementById("chartTmaQueue");
        if (ctxTma) {
            charts.tmaQueue = new Chart(ctxTma, {
                type: "bar",
                data: {
                    labels: state.queueLabels.slice(),
                    datasets: [
                        {
                            label: "TMA",
                            data: state.tmaQueue.slice(),
                            backgroundColor: state.queueLabels.map(function (_, i) {
                                return WEEK_COLORS[i % WEEK_COLORS.length];
                            }),
                            borderRadius: 4,
                            borderWidth: 0,
                        },
                    ],
                },
                options: {
                    indexAxis: "y",
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { x: scaleX, y: scaleY },
                },
            });
        }
        var ctxTme = document.getElementById("chartTmeQueue");
        if (ctxTme) {
            charts.tmeQueue = new Chart(ctxTme, {
                type: "bar",
                data: {
                    labels: state.queueLabels.slice(),
                    datasets: [
                        {
                            label: "TME",
                            data: state.tmeQueue.slice(),
                            backgroundColor: state.queueLabels.map(function (_, i) {
                                return WEEK_COLORS[
                                    (i + 3) % WEEK_COLORS.length
                                ];
                            }),
                            borderRadius: 4,
                            borderWidth: 0,
                        },
                    ],
                },
                options: {
                    indexAxis: "y",
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: { legend: { display: false } },
                    scales: { x: scaleX, y: scaleY },
                },
            });
        }
    }

    function initWeeklyCombo() {
        var ctx = document.getElementById("chartWeekly");
        if (!ctx) return;
        var days = [
            "28/04/24",
            "29/04/24",
            "30/04/24",
            "01/05/24",
            "02/05/24",
            "03/05/24",
            "04/05/24",
        ];
        var stacks = QUEUE_LABELS.map(function (name, i) {
            var base = 40 + i * 8;
            return {
                type: "bar",
                label: name,
                data: days.map(function () {
                    return Math.round(base + Math.random() * 35);
                }),
                backgroundColor: WEEK_COLORS[i % WEEK_COLORS.length],
                stack: "dia",
            };
        });
        var totals = [1015, 833, 827, 910, 892, 750, 584];
        charts.weekly = new Chart(ctx, {
            type: "bar",
            data: {
                labels: days,
                datasets: stacks.concat([
                    {
                        type: "line",
                        label: "TOTAL DO DIA",
                        data: totals,
                        borderColor: "#ffdd00",
                        backgroundColor: "rgba(255, 221, 0, 0.08)",
                        borderWidth: 2,
                        tension: 0.25,
                        pointRadius: 4,
                        pointBackgroundColor: "#ffdd00",
                        pointBorderColor: CHART_BORDER,
                        pointBorderWidth: 1,
                        yAxisID: "y",
                        order: 10,
                    },
                ]),
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: "index", intersect: false },
                plugins: {
                    legend: {
                        position: "bottom",
                        labels: {
                            boxWidth: 10,
                            padding: 5,
                            font: { size: 8 },
                            color: LEGEND_COLOR,
                        },
                    },
                },
                scales: {
                    x: {
                        stacked: true,
                        grid: { display: false },
                        ticks: { color: AXIS_TICK, maxRotation: 45 },
                    },
                    y: {
                        stacked: true,
                        min: 0,
                        max: 1200,
                        ticks: { stepSize: 200, color: AXIS_TICK },
                        grid: { color: AXIS_GRID },
                    },
                },
            },
        });
        snapshotWeekly();
    }

    function snapshotWeekly() {
        if (!charts.weekly) return;
        state.weeklySnapshot = charts.weekly.data.datasets
            .filter(function (d) {
                return d.type !== "line" && d.stack;
            })
            .map(function (ds) {
                return { data: ds.data.slice() };
            });
    }

    function restoreWeeklyFromSnapshot() {
        if (!charts.weekly || !state.weeklySnapshot) return;
        var j = 0;
        charts.weekly.data.datasets.forEach(function (ds) {
            if (ds.type === "line" || !ds.stack) return;
            if (state.weeklySnapshot[j]) {
                ds.data = state.weeklySnapshot[j].data.slice();
            }
            j++;
        });
    }

    function initGauge() {
        var ctx = document.getElementById("chartGauge");
        if (!ctx) return;
        charts.gauge = new Chart(ctx, {
            type: "doughnut",
            data: {
                labels: ["Aproveitamento", ""],
                datasets: [
                    {
                        data: [state.aproveit, 100 - state.aproveit],
                        backgroundColor: [
                            "#00f7ff",
                            "rgba(12, 22, 42, 0.95)",
                        ],
                        borderWidth: 0,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                rotation: -90,
                circumference: 180,
                cutout: "75%",
                plugins: {
                    legend: { display: false },
                    tooltip: { enabled: false },
                },
            },
        });
    }

    function seedOperators() {
        state.operators = [
            {
                name: "Rafael Torres Lira Santos (1132)",
                recv: 142,
                ans: 138,
                out: 45,
                lost: 4,
                talk: "04:12:33",
                pause: "00:45:10",
            },
            {
                name: "Maria Silva Oliveira (1088)",
                recv: 128,
                ans: 125,
                out: 38,
                lost: 3,
                talk: "03:55:20",
                pause: "00:32:00",
            },
            {
                name: "João Pedro Costa (1201)",
                recv: 155,
                ans: 152,
                out: 52,
                lost: 3,
                talk: "04:30:15",
                pause: "01:02:45",
            },
            {
                name: "Ana Carolina Lima (956)",
                recv: 98,
                ans: 96,
                out: 29,
                lost: 2,
                talk: "03:20:44",
                pause: "00:28:12",
            },
            {
                name: "Carlos Eduardo Souza (1104)",
                recv: 134,
                ans: 131,
                out: 41,
                lost: 3,
                talk: "04:05:10",
                pause: "00:51:30",
            },
            {
                name: "Fernanda Rocha Dias (1199)",
                recv: 112,
                ans: 110,
                out: 33,
                lost: 2,
                talk: "03:48:02",
                pause: "00:22:18",
            },
        ];
    }

    function renderOperatorTable() {
        var tbody = document.querySelector("#operatorTable tbody");
        if (!tbody) return;
        var q = (
            document.getElementById("opSearch") &&
            document.getElementById("opSearch").value.trim().toLowerCase()
        ) || "";
        var rows = state.operators.filter(function (op) {
            if (!q) return true;
            return op.name.toLowerCase().indexOf(q) !== -1;
        });
        tbody.innerHTML = rows
            .map(function (r) {
                return (
                    "<tr><td>" +
                    escapeHtml(r.name) +
                    "</td><td>" +
                    r.recv +
                    "</td><td>" +
                    r.ans +
                    "</td><td>" +
                    r.out +
                    "</td><td>" +
                    r.lost +
                    "</td><td>" +
                    r.talk +
                    "</td><td>" +
                    r.pause +
                    "</td></tr>"
                );
            })
            .join("");
        var hint = document.getElementById("opCountHint");
        if (hint) {
            hint.textContent =
                rows.length +
                (rows.length === 1 ? " operador" : " operadores") +
                (q ? " (filtrado)" : "");
        }
    }

    function pctPart(n, total) {
        if (!total) return "(0%)";
        return "(" + Math.round((n / total) * 100) + "%)";
    }

    function applyKpiDom() {
        function set(id, txt) {
            var el = document.getElementById(id);
            if (el) el.textContent = txt;
        }
        set("kpiRecebidas", String(state.recebidas));
        set("kpiAtendidas", String(state.atendidas));
        set("kpiFila", String(state.fila));
        set("kpiAtendimento", String(state.emAtend));
        set("kpiAbandon", String(state.abandon));
        set("kpiDesist", String(state.desist));
        set("kpiAbandonPct", pctPart(state.abandon, state.recebidas));
        set("kpiDesistPct", pctPart(state.desist, state.recebidas));
        set("kpiTma", formatHMS(state.tmaSec));
        set("kpiTme", formatHMS(state.tmeSec));
        set("kpiNivel", state.nivel + "%");
        set("ligHojeRecv", String(state.ligRecv));
        set("ligHojeAns", String(state.ligAns));
        set("ligHojeDes", String(state.ligDes));
        set("ligHojeAbn", String(state.ligAbn));
        set("donutAnsTotal", String(state.ansTotal));
        set("donutAbTotal", String(state.abTotal));
        var gp = document.getElementById("gaugePctText");
        if (gp) gp.textContent = String(state.aproveit).replace(".", ",") + "%";
    }

    function syncChartsFromState() {
        if (charts.status) {
            charts.status.data.datasets[0].data = state.status.slice();
            charts.status.update();
        }
        if (charts.tmaDept) {
            charts.tmaDept.data.datasets[0].data = state.tmaDept.slice();
            charts.tmaDept.update();
        }
        if (charts.donutAns) {
            charts.donutAns.data.datasets[0].data = [
                state.ansUnder30,
                Math.max(0.1, 100 - state.ansUnder30),
            ];
            charts.donutAns.update();
        }
        if (charts.donutAb) {
            charts.donutAb.data.datasets[0].data = [
                state.abUnder30,
                Math.max(0.1, 100 - state.abUnder30),
            ];
            charts.donutAb.update();
        }
        if (charts.tmaQueue) {
            charts.tmaQueue.data.datasets[0].data = state.tmaQueue.slice();
            charts.tmaQueue.update();
        }
        if (charts.tmeQueue) {
            charts.tmeQueue.data.datasets[0].data = state.tmeQueue.slice();
            charts.tmeQueue.update();
        }
        if (charts.gauge) {
            charts.gauge.data.datasets[0].data = [
                state.aproveit,
                100 - state.aproveit,
            ];
            charts.gauge.update();
        }
    }

    function mutateStateRandom() {
        state.recebidas = clamp(state.recebidas + randInt(-25, 25), 400, 750);
        state.atendidas = clamp(
            state.atendidas + randInt(-20, 20),
            Math.floor(state.recebidas * 0.85),
            state.recebidas
        );
        state.fila = clamp(state.fila + randInt(-2, 3), 0, 25);
        state.emAtend = clamp(state.emAtend + randInt(-3, 4), 4, 35);
        state.abandon = clamp(state.abandon + randInt(-2, 2), 0, 30);
        state.desist = clamp(state.desist + randInt(-2, 2), 0, 30);
        state.tmaSec = clamp(state.tmaSec + randInt(-40, 40), 240, 540);
        state.tmeSec = clamp(state.tmeSec + randInt(-8, 8), 5, 120);
        state.nivel = clamp(state.nivel + randInt(-2, 1), 90, 100);
        state.ligRecv = state.recebidas + randInt(20, 60);
        state.ligAns = state.atendidas + randInt(15, 50);
        state.ligDes = state.desist;
        state.ligAbn = state.abandon;
        state.aproveit = clamp(
            Math.round((state.ligAns / Math.max(1, state.ligRecv)) * 1000) / 10,
            85,
            100
        );
        state.ansTotal = state.atendidas + randInt(-5, 15);
        state.ansUnder30 = clamp(
            Math.round(state.ansUnder30 * 10 + (Math.random() - 0.5) * 8) / 10,
            88,
            99.5
        );
        state.abTotal = clamp(state.abandon + state.desist + randInt(-2, 4), 5, 40);
        state.abUnder30 = clamp(
            Math.round(state.abUnder30 * 10 + (Math.random() - 0.5) * 10) / 10,
            40,
            85
        );

        var sum0 = 0;
        var st = state.status.map(function (v, i) {
            var nv = clamp(v + randInt(-4, 4), i === 3 ? 2 : 5, i === 0 ? 70 : 55);
            sum0 += nv;
            return nv;
        });
        var scale = 100 / sum0;
        state.status = st.map(function (v) {
            return Math.max(3, Math.round(v * scale));
        });

        state.tmaDept = state.tmaDept.map(function (v) {
            return Math.round((v + (Math.random() - 0.5) * 1.2) * 10) / 10;
        });
        state.tmaQueue = state.tmaQueue.map(function (v) {
            return Math.round((v + (Math.random() - 0.5) * 0.8) * 10) / 10;
        });
        state.tmeQueue = state.tmeQueue.map(function (v) {
            return Math.max(
                0.08,
                Math.round((v + (Math.random() - 0.5) * 0.08) * 100) / 100
            );
        });

        state.operators.forEach(function (op) {
            op.recv = clamp(op.recv + randInt(-5, 6), 60, 220);
            op.ans = clamp(op.ans + randInt(-5, 5), Math.floor(op.recv * 0.88), op.recv);
            op.out = clamp(op.out + randInt(-3, 4), 15, 70);
            op.lost = clamp(op.lost + randInt(-1, 1), 0, 12);
        });

        if (charts.weekly && charts.weekly.data.datasets.length) {
            charts.weekly.data.datasets.forEach(function (ds) {
                if (ds.type === "line" || ds.label === "TOTAL DO DIA") return;
                if (!ds.data) return;
                ds.data = ds.data.map(function (v) {
                    return Math.max(
                        20,
                        Math.round(v + (Math.random() - 0.5) * 12)
                    );
                });
            });
            var lineDs = charts.weekly.data.datasets.find(function (d) {
                return d.type === "line";
            });
            if (lineDs && lineDs.data) {
                lineDs.data = lineDs.data.map(function (v, i) {
                    return clamp(
                        v + randInt(-40, 40),
                        400 + i * 20,
                        1150
                    );
                });
            }
        }
    }

    function applyQueueBias(filterVal) {
        if (!charts.weekly) return;
        restoreWeeklyFromSnapshot();
        var idx = QUEUE_MAP[filterVal];
        if (idx == null) {
            charts.weekly.update();
            return;
        }
        charts.weekly.data.datasets.forEach(function (ds, i) {
            if (ds.type === "line" || !ds.data || !ds.stack) return;
            var bias = i === idx ? 1.2 : 0.9;
            ds.data = ds.data.map(function (v) {
                return Math.max(15, Math.round(v * bias));
            });
        });
        charts.weekly.update();
    }

    function seedAlerts() {
        state.alerts = [
            {
                id: alertIdSeq++,
                t: Date.now() - 120000,
                text: "Todos os troncos SIP operacionais.",
                level: "info",
                read: true,
            },
            {
                id: alertIdSeq++,
                t: Date.now() - 600000,
                text: "Backup de gravações concluído com sucesso.",
                level: "ok",
                read: true,
            },
            {
                id: alertIdSeq++,
                t: Date.now() - 900000,
                text: "Pico de chamadas na fila DETRAN (monitorar).",
                level: "warn",
                read: false,
            },
        ];
        renderAlerts();
    }

    function addAlert(text, level) {
        state.alerts.unshift({
            id: alertIdSeq++,
            t: Date.now(),
            text: text,
            level: level || "info",
            read: false,
        });
        if (state.alerts.length > 40) state.alerts.pop();
        renderAlerts();
    }

    function unreadCount() {
        return state.alerts.filter(function (a) {
            return !a.read;
        }).length;
    }

    function renderAlerts() {
        var ul = document.getElementById("alertsList");
        var badge = document.getElementById("alertBadge");
        if (!ul) return;
        ul.innerHTML = state.alerts
            .map(function (a) {
                var time = new Date(a.t).toLocaleString("pt-BR");
                var cls = a.read ? "" : " unread";
                return (
                    "<li class='" +
                    cls.trim() +
                    "' data-id='" +
                    a.id +
                    "'><span class='alert-level'>" +
                    escapeHtml(a.level) +
                    "</span>" +
                    escapeHtml(a.text) +
                    "<span class='alert-meta'>" +
                    escapeHtml(time) +
                    "</span></li>"
                );
            })
            .join("");
        var n = unreadCount();
        if (badge) {
            badge.hidden = n === 0;
            badge.textContent = String(n);
        }
    }

    function tickSimulatedUpdate() {
        if (!charts.weekly || !charts.weekly.data.datasets.length) return;
        charts.weekly.data.datasets.forEach(function (ds) {
            if (ds.type === "line" || ds.label === "TOTAL DO DIA") return;
            if (!ds.data) return;
            ds.data = ds.data.map(function (v) {
                return Math.max(
                    20,
                    Math.round(v + (Math.random() - 0.5) * 8)
                );
            });
        });
        var lineDs = charts.weekly.data.datasets.find(function (d) {
            return d.type === "line";
        });
        if (lineDs && lineDs.data) {
            lineDs.data[lineDs.data.length - 1] = clamp(
                lineDs.data[lineDs.data.length - 1] +
                    Math.round((Math.random() - 0.5) * 15),
                400,
                1150
            );
        }
        charts.weekly.update("none");
    }

    function setLastSync() {
        var el = document.getElementById("lastSyncTime");
        if (el) {
            el.textContent = new Date().toLocaleString("pt-BR");
        }
    }

    function clockTick() {
        var el = document.getElementById("clockDisplay");
        if (el) {
            el.textContent = new Date().toLocaleTimeString("pt-BR", {
                hour12: false,
            });
        }
    }

    function exportOperatorsCsv() {
        var q = (
            document.getElementById("opSearch") &&
            document.getElementById("opSearch").value.trim().toLowerCase()
        ) || "";
        var rows = state.operators.filter(function (op) {
            if (!q) return true;
            return op.name.toLowerCase().indexOf(q) !== -1;
        });
        var header = [
            "Operador",
            "Recebidas",
            "Atendidas",
            "Realizadas",
            "Perdidas",
            "Tempo atendimento",
            "Pausa",
        ];
        var lines = [header.join(";")].concat(
            rows.map(function (r) {
                return [
                    '"' + r.name.replace(/"/g, '""') + '"',
                    r.recv,
                    r.ans,
                    r.out,
                    r.lost,
                    r.talk,
                    r.pause,
                ].join(";");
            })
        );
        var blob = new Blob(["\ufeff" + lines.join("\n")], {
            type: "text/csv;charset=utf-8;",
        });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "operadores_" + Date.now() + ".csv";
        a.click();
        URL.revokeObjectURL(a.href);
        showToast("CSV exportado.");
    }

    function setupAutoRefresh() {
        function schedule() {
            if (state.autoTimer) {
                clearInterval(state.autoTimer);
                state.autoTimer = null;
            }
            var toggle = document.getElementById("autoRefreshToggle");
            var sel = document.getElementById("autoRefreshInterval");
            if (!toggle || !toggle.checked || !sel) return;
            var ms = parseInt(sel.value, 10) || 30000;
            state.autoTimer = setInterval(function () {
                NexusDash.refreshAll(true);
            }, ms);
        }
        var toggle = document.getElementById("autoRefreshToggle");
        var sel = document.getElementById("autoRefreshInterval");
        if (toggle) toggle.addEventListener("change", schedule);
        if (sel) sel.addEventListener("change", schedule);
    }

    function closeDrawers() {
        document.getElementById("navDrawer").classList.remove("open");
        document.getElementById("alertsDrawer").classList.remove("open");
        document.getElementById("drawerBackdrop").classList.remove("active");
        document.getElementById("navDrawer").setAttribute("aria-hidden", "true");
        document.getElementById("alertsDrawer").setAttribute("aria-hidden", "true");
    }

    var NexusDash = {
        refreshAll: function (showNotif) {
            mutateStateRandom();
            applyKpiDom();
            syncChartsFromState();
            renderOperatorTable();
            setLastSync();
            if (showNotif) {
                showToast("Métricas sincronizadas.");
                if (Math.random() < 0.35) {
                    addAlert(
                        "Variação detectada em filas prioritárias.",
                        "warn"
                    );
                }
            }
        },

        openNavDrawer: function () {
            document.getElementById("drawerBackdrop").classList.add("active");
            document.getElementById("navDrawer").classList.add("open");
            document.getElementById("navDrawer").setAttribute("aria-hidden", "false");
            document.getElementById("alertsDrawer").setAttribute("aria-hidden", "true");
        },

        closeNavDrawer: function () {
            document.getElementById("navDrawer").classList.remove("open");
            document.getElementById("navDrawer").setAttribute("aria-hidden", "true");
            if (!document.getElementById("alertsDrawer").classList.contains("open")) {
                document.getElementById("drawerBackdrop").classList.remove("active");
            }
        },

        toggleAlertsDrawer: function () {
            var d = document.getElementById("alertsDrawer");
            var open = d.classList.toggle("open");
            document.getElementById("drawerBackdrop").classList.toggle("active", open);
            d.setAttribute("aria-hidden", open ? "false" : "true");
            document.getElementById("navDrawer").classList.remove("open");
            if (open) {
                state.alerts.forEach(function (a) {
                    a.read = true;
                });
                renderAlerts();
            }
        },

        closeDrawers: closeDrawers,

        scrollToId: function (id) {
            var el = document.getElementById(id);
            if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
            closeDrawers();
        },
    };

    window.NexusDash = NexusDash;

    window.addEventListener("DOMContentLoaded", function () {
        if (!checkAuth()) return;

        initParticles();
        seedOperators();

        document
            .getElementById("modalConfirmBtn")
            .addEventListener("click", confirmModal);
        document
            .getElementById("modalCancelBtn")
            .addEventListener("click", closeModal);
        document.getElementById("confirmModal").addEventListener("click", function (e) {
            if (e.target.id === "confirmModal") closeModal();
        });

        initStatusPie();
        initTmaDeptBar();
        initDonutAnswered();
        initDonutAbandoned();
        initQueueBars();
        initWeeklyCombo();
        initGauge();
        applyKpiDom();
        renderOperatorTable();
        setLastSync();
        seedAlerts();

        setInterval(clockTick, 1000);
        clockTick();

        document.getElementById("btnRefresh").addEventListener("click", function () {
            NexusDash.refreshAll(true);
        });
        document.getElementById("btnPrint").addEventListener("click", function () {
            window.print();
        });
        document.getElementById("btnExportCsv").addEventListener("click", exportOperatorsCsv);
        document.getElementById("opSearch").addEventListener("input", renderOperatorTable);

        document.getElementById("queueFilter").addEventListener("change", function () {
            var v = this.value;
            showToast(
                v === "all"
                    ? "Exibindo todas as filas."
                    : "Destacando dados da fila selecionada."
            );
            applyQueueBias(v);
        });

        document.getElementById("drawerBackdrop").addEventListener("click", closeDrawers);

        document.getElementById("btnMarkAllRead").addEventListener("click", function () {
            state.alerts.forEach(function (a) {
                a.read = true;
            });
            renderAlerts();
            showToast("Alertas marcados como lidos.");
        });
        document.getElementById("btnClearAlerts").addEventListener("click", function () {
            state.alerts = [];
            renderAlerts();
            showToast("Lista de alertas limpa.");
        });

        document.getElementById("btnFocusMode").addEventListener("click", function () {
            var shell = document.querySelector(".dashboard-shell");
            state.focusMode = !state.focusMode;
            shell.classList.toggle("focus-mode", state.focusMode);
            showToast(
                state.focusMode
                    ? "Modo foco: KPIs e ligações de hoje."
                    : "Modo foco desligado."
            );
            closeDrawers();
        });

        document.getElementById("reduceFxToggle").addEventListener("change", function () {
            document.body.classList.toggle("reduce-fx", this.checked);
            showToast(this.checked ? "Efeitos reduzidos." : "Efeitos completos.");
        });

        setupAutoRefresh();

        document.addEventListener("keydown", function (e) {
            if (e.altKey && (e.code === "KeyR" || e.key === "r" || e.key === "R")) {
                e.preventDefault();
                NexusDash.refreshAll(true);
            }
            if (e.key === "Escape") {
                closeDrawers();
                closeModal();
            }
        });

        setInterval(tickSimulatedUpdate, 8000);
    });
})();
