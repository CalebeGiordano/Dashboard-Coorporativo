(function () {
    "use strict";

    const charts = {};
    const CHART_BORDER = "#0f141d";
    const AXIS_GRID = "rgba(148, 163, 184, 0.08)";
    const AXIS_TICK = "rgba(203, 213, 225, 0.78)";
    const LEGEND_COLOR = "rgba(226, 232, 240, 0.72)";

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
        "#5eead4",
        "#38bdf8",
        "#818cf8",
        "#a78bfa",
        "#34d399",
        "#fbbf24",
        "#94a3b8",
        "#64748b",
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
        rtTickCount: 0,
        opSortKey: "recv",
        opSortDir: -1,
        opPage: 0,
        opPageSize: 4,
        lastSyncMs: Date.now(),
        hourlyRecv: [],
        periodView: "day",
        vsYesterdayPct: 2.4,
        activeAgents: 46,
        uptimePct: 99.94,
        nsCelebrate: false,
        timelineEvents: [],
        simRelLagMs: 108,
        simRelP95Ms: 52,
        simRelBudgetPct: 97.2,
        tableDensity: "comfort",
        workspace: "balanced",
        kpiPrev: null,
        operationalScenario: "normal",
        sparkRecv: [],
        sparkAns: [],
        sparkFila: [],
        sparkLive: [],
        occEstPct: 81.4,
        pendingCallbacks: 14,
        qaSampleSize: 32,
        emailBacklogSim: 96,
        chamados: [],
        chamadoSeq: 10420,
        chamadosTab: "inbox",
        chamadosStatusFilter: "all",
        chamadosAutoRx: false,
        chamadoSimTimer: null,
        chamadoActiveId: null,
        chamadosSearchFilter: "",
        pulseHistory: [],
        theme: "dark",
        soundEnabled: true,
    };

    var SESSION_NOTE_KEY = "g4f_nexus_session_note_v1";
    var PWA_DISMISS_KEY = "g4f_nexus_pwa_dismiss_v1";
    var CHAMADOS_KEY = "g4f_nexus_chamados_v1";
    var ONBOARD_KEY = "g4f_nexus_onboard_seen_v1";
    var DASH_PREFS_KEY = "g4f_nexus_dash_prefs_v1";
    var HANDOFF_KEY = "g4f_handoff_done_v1";
    var HANDOFF_ITEMS = [
        { id: "h1", label: "Conferir troncos SIP e gravação ativa" },
        { id: "h2", label: "Validar filas críticas e metas de SLA do turno" },
        { id: "h3", label: "Sincronizar com WFM (pausas / excesso)" },
        { id: "h4", label: "Checar incidentes abertos e bridge (se houver)" },
        { id: "h5", label: "Revisar alertas não lidos e timeline" },
    ];

    var TIMELINE_RANDOM_POOL = [
        { sev: "info", msg: "WFM publicou nova previsão de headcount para o pico das 18h." },
        { sev: "info", msg: "Skill CPTM dentro da meta de TME nas últimas 6 janelas." },
        { sev: "warn", msg: "Fila DETRAN aproximando do limite de conforto — supervisão notificada." },
        { sev: "info", msg: "Replay de CDC validado para o lote corrente (idemência ok)." },
        { sev: "warn", msg: "Latência de ingestão oscilou; correlacionar com eventos de rede." },
        { sev: "info", msg: "Campanha outbound pausada automaticamente por política de ocupação." },
        { sev: "crit", msg: "Simulação: incidente P3 aberto — bridge de guerra opcional (dry-run)." },
        { sev: "info", msg: "Qualidade liberou nova versão do script de saudação para o cluster A." },
    ];

    var alertIdSeq = 1;

    /** Simulação de canal de dados / CDC (Change Data Capture) */
    var rt = {
        seq: 184902,
        batchId: 28491,
        latencyMs: 38,
        throughput: 14.2,
        health: "ok",
        healthUntil: 0,
        channel: "SIG-CX-01",
    };

    var activityLog = [];
    var rtIngestTimer = null;
    var rtStripTimer = null;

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

    function formatUtcHms() {
        var d = new Date();
        return (
            d.getUTCFullYear() +
            "-" +
            pad2(d.getUTCMonth() + 1) +
            "-" +
            pad2(d.getUTCDate()) +
            " " +
            pad2(d.getUTCHours()) +
            ":" +
            pad2(d.getUTCMinutes()) +
            ":" +
            pad2(d.getUTCSeconds()) +
            " UTC"
        );
    }

    function hmsToSec(hms) {
        var p = String(hms).split(":");
        if (p.length !== 3) return 0;
        return (
            (parseInt(p[0], 10) || 0) * 3600 +
            (parseInt(p[1], 10) || 0) * 60 +
            (parseInt(p[2], 10) || 0)
        );
    }

    function secToHms(sec) {
        sec = Math.max(0, sec % 86400);
        var h = Math.floor(sec / 3600);
        var m = Math.floor((sec % 3600) / 60);
        var s = sec % 60;
        return pad2(h) + ":" + pad2(m) + ":" + pad2(s);
    }

    function addSecondsToHms(hms, add) {
        return secToHms(hmsToSec(hms) + add);
    }

    var CDC_SCENARIOS = [
        {
            code: "CALL_ENQ",
            level: "",
            pickMsg: function () {
                var q = QUEUE_LABELS[randInt(0, QUEUE_LABELS.length - 1)];
                return "Chamada enfileirada · skill " + q + " · pos " + randInt(1, 12);
            },
        },
        {
            code: "CALL_DEQ",
            level: "",
            pickMsg: function () {
                return (
                    "Atribuição de agente · ext " +
                    randInt(2000, 2099) +
                    " · ring " +
                    randInt(1, 4) +
                    "s"
                );
            },
        },
        {
            code: "DISP_COMMIT",
            level: "",
            pickMsg: function () {
                var d = ["RESOLVED", "TRANSFER", "ABANDON", "NO_ANS"][randInt(0, 3)];
                return "Disposition persistida · " + d + " · idem_key ok";
            },
        },
        {
            code: "METRIC_TICK",
            level: "",
            pickMsg: function () {
                return (
                    "Agregação incremental · janela 60s · shard " +
                    randInt(1, 6) +
                    "/" +
                    randInt(6, 8)
                );
            },
        },
        {
            code: "HEARTBEAT",
            level: "",
            pickMsg: function () {
                return "Keep-alive broker · canal " + rt.channel + " · offset avançado";
            },
        },
        {
            code: "LAG_SPIKE",
            level: "warn",
            pickMsg: function () {
                return "Backoff aplicado · fila prioritária · retry em " + randInt(80, 220) + "ms";
            },
        },
        {
            code: "REPLAY",
            level: "",
            pickMsg: function () {
                return "Offset replay verificado · duplicata descartada (idempotência)";
            },
        },
        {
            code: "SIP_OK",
            level: "",
            pickMsg: function () {
                return "OPTIONS 200 · trunk " + ["SP-01", "SP-02", "RJ-01"][randInt(0, 2)];
            },
        },
    ];

    function renderActivityFeed() {
        var el = document.getElementById("activityFeed");
        var ctr = document.getElementById("feedCounter");
        if (!el) return;
        var rows = activityLog.slice(0, 90);
        el.innerHTML = rows
            .map(function (row, idx) {
                var rowClass = "feed-row";
                if (idx === 0) rowClass += " feed-row-new";
                if (row.level === "warn") rowClass += " warn";
                if (row.level === "err") rowClass += " err";
                return (
                    "<div class='" +
                    rowClass +
                    "'><span class='feed-ts'>" +
                    escapeHtml(row.ts) +
                    "</span><span class='feed-code'>" +
                    escapeHtml(row.code) +
                    "</span><span class='feed-msg'>" +
                    escapeHtml(row.msg) +
                    "</span></div>"
                );
            })
            .join("");
        if (ctr) {
            ctr.textContent =
                activityLog.length +
                (activityLog.length === 1 ? " evento" : " eventos");
        }
    }

    function pushCdcEvent() {
        var sc = CDC_SCENARIOS[randInt(0, CDC_SCENARIOS.length - 1)];
        var now = new Date();
        var ts = now.toLocaleTimeString("pt-BR", { hour12: false });
        var msg = sc.pickMsg();
        activityLog.unshift({
            ts: ts,
            code: sc.code,
            msg: msg,
            level: sc.level,
        });
        if (activityLog.length > 100) activityLog.pop();
        renderActivityFeed();

        rt.seq += randInt(1, 5);
        rt.throughput = Math.round(
            clamp(rt.throughput + (Math.random() - 0.45) * 4, 4, 95) * 10
        ) / 10;

        if (sc.code === "LAG_SPIKE") {
            rt.latencyMs = clamp(rt.latencyMs + randInt(15, 45), 20, 160);
        } else if (sc.code === "CALL_ENQ") {
            rt.latencyMs = clamp(rt.latencyMs + randInt(-6, 10), 18, 120);
        } else {
            rt.latencyMs = clamp(rt.latencyMs + randInt(-10, 8), 18, 120);
        }

        if (Math.random() < 0.08) {
            rt.batchId += 1;
        }

        var strip = document.getElementById("statusStrip");
        var hint = document.getElementById("rtIngestHint");
        if (strip) {
            strip.classList.add("pulse-ingest");
            setTimeout(function () {
                strip.classList.remove("pulse-ingest");
            }, 380);
        }
        if (hint) {
            hint.textContent =
                "Último evento: " + sc.code + " · " + now.toLocaleTimeString("pt-BR");
        }

        applyIngestCorrelation(sc.code);

        updateRtStripDom();

        if (sc.level === "warn" && Math.random() < 0.45) {
            addAlert("Canal apresentou atraso momentâneo (simulação).", "warn");
        }
    }

    function applyIngestCorrelation(code) {
        if (code === "CALL_ENQ") {
            state.fila = clamp(state.fila + randInt(0, 2), 0, 40);
            state.recebidas = clamp(state.recebidas + randInt(0, 3), 350, 900);
        } else if (code === "CALL_DEQ") {
            state.fila = clamp(state.fila - randInt(0, 2), 0, 40);
            state.emAtend = clamp(state.emAtend + randInt(-1, 2), 3, 40);
        } else if (code === "DISP_COMMIT") {
            state.atendidas = clamp(
                state.atendidas + randInt(0, 2),
                Math.floor(state.recebidas * 0.82),
                state.recebidas
            );
            state.emAtend = clamp(state.emAtend - randInt(0, 1), 3, 40);
        }
    }

    function updateRtStripDom() {
        var ch = document.getElementById("rtChannel");
        var bat = document.getElementById("rtBatch");
        var lat = document.getElementById("rtLatency");
        var thr = document.getElementById("rtThroughput");
        var utc = document.getElementById("rtServerUtc");
        var seq = document.getElementById("rtSeq");
        var live = document.getElementById("statusStrip");
        if (ch) ch.textContent = rt.channel;
        if (bat) bat.textContent = String(rt.batchId);
        if (thr) thr.textContent = String(rt.throughput);
        if (utc) utc.textContent = formatUtcHms();
        if (seq) seq.textContent = "seq: " + rt.seq;
        if (lat) {
            lat.textContent = String(Math.round(rt.latencyMs));
            lat.classList.remove("lat-good", "lat-warn", "lat-bad");
            if (rt.latencyMs < 48) lat.classList.add("lat-good");
            else if (rt.latencyMs < 88) lat.classList.add("lat-warn");
            else lat.classList.add("lat-bad");
        }
        if (live) {
            live.classList.toggle("ingesting", rt.latencyMs > 72);
            live.classList.toggle("degraded", rt.health === "degraded");
        }
        var lab = document.getElementById("liveLabel");
        if (lab) {
            lab.textContent =
                rt.health === "ok"
                    ? "Stream ao vivo"
                    : rt.health === "degraded"
                    ? "Stream (degradado)"
                    : "Stream indisponível";
        }
        setRtHealthUi();
    }

    function setRtHealthUi() {
        var h = document.getElementById("rtHealth");
        if (!h) return;
        h.setAttribute("data-health", rt.health);
        if (rt.health === "ok") h.textContent = "Operacional";
        else if (rt.health === "degraded") h.textContent = "Degradado";
        else h.textContent = "Indisponível";
        var pill = document.getElementById("connPill");
        var lbl = document.getElementById("connPillLabel");
        if (pill) pill.setAttribute("data-conn", rt.health);
        if (lbl) {
            if (rt.health === "ok") lbl.textContent = "Online · sim.";
            else if (rt.health === "degraded") lbl.textContent = "Instável · sim.";
            else lbl.textContent = "Offline · sim.";
        }
    }

    function maybeShiftRtHealth() {
        var t = Date.now();
        if (t < rt.healthUntil) return;
        if (rt.health === "degraded" && Math.random() < 0.55) {
            rt.health = "ok";
            rt.healthUntil = t + randInt(12000, 40000);
            return;
        }
        if (rt.health === "ok" && Math.random() < 0.04) {
            rt.health = "degraded";
            rt.healthUntil = t + randInt(6000, 14000);
        }
    }

    function tickRtMicro() {
        rt.seq += randInt(0, 2);
        rt.latencyMs = clamp(
            rt.latencyMs + (Math.random() - 0.52) * 6,
            16,
            140
        );
        rt.throughput = Math.round(
            clamp(rt.throughput + (Math.random() - 0.5) * 1.8, 4, 95) * 10
        ) / 10;
        maybeShiftRtHealth();
        state.simRelLagMs = clamp(
            state.simRelLagMs + (Math.random() - 0.5) * 10,
            62,
            210
        );
        state.simRelP95Ms = clamp(
            state.simRelP95Ms + (Math.random() - 0.48) * 5,
            Math.max(28, rt.latencyMs * 0.85),
            125
        );
        state.simRelBudgetPct = clamp(
            state.simRelBudgetPct + (Math.random() - 0.5) * 0.14,
            87.5,
            99.6
        );
        updateRtStripDom();
        updateReliabilityStrip();
    }

    function mutateStateLight() {
        state.recebidas = clamp(state.recebidas + randInt(-8, 10), 400, 780);
        state.atendidas = clamp(
            state.atendidas + randInt(-6, 8),
            Math.floor(state.recebidas * 0.86),
            state.recebidas
        );
        state.fila = clamp(state.fila + randInt(-2, 2), 0, 35);
        state.emAtend = clamp(state.emAtend + randInt(-2, 2), 4, 34);
        state.abandon = clamp(state.abandon + randInt(-1, 1), 0, 28);
        state.desist = clamp(state.desist + randInt(-1, 1), 0, 28);
        state.tmaSec = clamp(state.tmaSec + randInt(-18, 18), 240, 540);
        state.tmeSec = clamp(state.tmeSec + randInt(-4, 4), 5, 120);
        state.nivel = clamp(state.nivel + randInt(-1, 1), 91, 100);
        state.ligRecv = clamp(state.ligRecv + randInt(-6, 8), 520, 720);
        state.ligAns = clamp(state.ligAns + randInt(-5, 7), 480, 700);
        state.ligDes = state.desist;
        state.ligAbn = state.abandon;
        state.aproveit = clamp(
            Math.round((state.ligAns / Math.max(1, state.ligRecv)) * 1000) / 10,
            86,
            100
        );
        state.ansTotal = clamp(state.ansTotal + randInt(-3, 4), 400, 800);
        state.ansUnder30 = clamp(
            Math.round(state.ansUnder30 * 10 + (Math.random() - 0.5) * 4) / 10,
            88,
            99.5
        );
        state.abTotal = clamp(state.abandon + state.desist + randInt(-1, 2), 4, 36);
        state.abUnder30 = clamp(
            Math.round(state.abUnder30 * 10 + (Math.random() - 0.5) * 6) / 10,
            42,
            84
        );

        var sum0 = 0;
        var st = state.status.map(function (v, i) {
            var nv = clamp(v + randInt(-2, 2), i === 3 ? 2 : 6, i === 0 ? 68 : 52);
            sum0 += nv;
            return nv;
        });
        var scale = 100 / sum0;
        state.status = st.map(function (v) {
            return Math.max(3, Math.round(v * scale));
        });

        state.tmaDept = state.tmaDept.map(function (v) {
            return Math.round((v + (Math.random() - 0.5) * 0.5) * 10) / 10;
        });
        state.tmaQueue = state.tmaQueue.map(function (v) {
            return Math.round((v + (Math.random() - 0.5) * 0.35) * 10) / 10;
        });
        state.tmeQueue = state.tmeQueue.map(function (v) {
            return Math.max(
                0.08,
                Math.round((v + (Math.random() - 0.5) * 0.05) * 100) / 100
            );
        });

        state.operators.forEach(function (op) {
            op.recv = clamp(op.recv + randInt(-2, 3), 60, 220);
            op.ans = clamp(
                op.ans + randInt(-2, 2),
                Math.floor(op.recv * 0.88),
                op.recv
            );
            op.out = clamp(op.out + randInt(-1, 2), 15, 70);
            op.lost = clamp(op.lost + randInt(-1, 1), 0, 12);
        });
        state.vsYesterdayPct = clamp(
            state.vsYesterdayPct + (Math.random() - 0.5) * 0.35,
            -3.5,
            6.5
        );
        state.activeAgents = clamp(
            state.activeAgents + randInt(-1, 1),
            38,
            52
        );
        state.uptimePct = clamp(
            Math.round((state.uptimePct + (Math.random() - 0.5) * 0.015) * 100) / 100,
            99.72,
            99.99
        );
        state.occEstPct = clamp(
            Math.round((state.occEstPct + (Math.random() - 0.48) * 1.6) * 10) / 10,
            68,
            94
        );
        state.pendingCallbacks = clamp(state.pendingCallbacks + randInt(-1, 1), 0, 48);
        state.qaSampleSize = clamp(state.qaSampleSize + randInt(-1, 1), 18, 55);
        state.emailBacklogSim = clamp(state.emailBacklogSim + randInt(-2, 2), 40, 220);
        applyScenarioLayer();
        maybeAppendTimelineEvent();
    }

    function applyScenarioLayer() {
        var scen = state.operationalScenario || "normal";
        if (scen === "peak") {
            state.recebidas = clamp(state.recebidas + randInt(0, 7), 400, 850);
            state.fila = clamp(state.fila + randInt(0, 3), 0, 42);
            state.emAtend = clamp(state.emAtend + randInt(0, 2), 4, 40);
        } else if (scen === "incident") {
            state.abandon = clamp(state.abandon + randInt(0, 2), 0, 35);
            state.desist = clamp(state.desist + randInt(0, 2), 0, 35);
            if (Math.random() < 0.2) {
                rt.latencyMs = clamp(rt.latencyMs + randInt(10, 38), 22, 145);
                rt.health = "degraded";
                rt.healthUntil = Date.now() + randInt(5000, 16000);
                setRtHealthUi();
            }
        }
    }

    function bumpOperatorHoldTimes() {
        state.operators.forEach(function (op) {
            op.talk = addSecondsToHms(op.talk, randInt(0, 4));
            op.pause = addSecondsToHms(op.pause, randInt(0, 2));
        });
    }

    function bumpWeeklyChartSoft() {
        if (!charts.weekly || !charts.weekly.data.datasets.length) return;
        charts.weekly.data.datasets.forEach(function (ds) {
            if (ds.type === "line" || ds.label === "TOTAL DO DIA") return;
            if (!ds.data) return;
            ds.data = ds.data.map(function (v) {
                return Math.max(18, Math.round(v + (Math.random() - 0.5) * 6));
            });
        });
        var lineDs = charts.weekly.data.datasets.find(function (d) {
            return d.type === "line";
        });
        if (lineDs && lineDs.data) {
            lineDs.data[lineDs.data.length - 1] = clamp(
                lineDs.data[lineDs.data.length - 1] +
                    Math.round((Math.random() - 0.5) * 12),
                420,
                1120
            );
        }
        charts.weekly.update();
        snapshotWeekly();
    }

    function renderQueueWaitBlock() {
        var block = document.getElementById("queueWaitBlock");
        if (!block) return;
        var n = state.fila;
        if (n < 1) {
            block.className = "wait-placeholder";
            block.innerHTML =
                '<i class="fas fa-phone-volume"></i><p>Nenhuma chamada em espera</p>';
            return;
        }
        var names = [
            "Cliente · protocolo " + randInt(184000, 189999),
            "Ouvidoria · ticket Q" + randInt(120, 999),
            "DETRAN · consulta " + randInt(2200, 9900),
            "CPTM · integração " + randInt(3100, 8800),
            "Saúde · regulação " + randInt(500, 9999),
        ];
        var rows = [];
        var maxShow = Math.min(n, 6);
        for (var i = 0; i < maxShow; i++) {
            var waitSec = randInt(12, 220) + i * randInt(2, 18);
            rows.push(
                '<div class="queue-live-row"><span class="q-name">' +
                    escapeHtml(names[(i + randInt(0, 2)) % names.length]) +
                    '</span><span class="q-wait">' +
                    formatHMS(waitSec) +
                    "</span></div>"
            );
        }
        block.className = "wait-placeholder queue-live";
        block.innerHTML =
            '<div class="queue-live-head"><span>Em espera</span><span class="pill">' +
            n +
            (n === 1 ? " chamada" : " chamadas") +
            "</span></div><div class=\"queue-live-list\">" +
            rows.join("") +
            (n > maxShow
                ? '<div class="queue-live-row"><span class="q-name">+' +
                  (n - maxShow) +
                  " na fila…</span><span class=\"q-wait\">—</span></div>"
                : "") +
            "</div>";
    }

    function flashKpiTick(ids) {
        ids.forEach(function (id) {
            var el = document.getElementById(id);
            if (!el) return;
            el.classList.remove("kpi-tick");
            void el.offsetWidth;
            el.classList.add("kpi-tick");
            setTimeout(function () {
                el.classList.remove("kpi-tick");
            }, 500);
        });
    }

    function seedActivityLog() {
        activityLog.length = 0;
        for (var j = 0; j < 5; j++) {
            var sc = CDC_SCENARIOS[j % CDC_SCENARIOS.length];
            var now = new Date(Date.now() - (5 - j) * 6500);
            var ts = now.toLocaleTimeString("pt-BR", { hour12: false });
            activityLog.unshift({
                ts: ts,
                code: sc.code,
                msg: sc.pickMsg(),
                level: sc.level || "",
            });
        }
        renderActivityFeed();
        var hint = document.getElementById("rtIngestHint");
        if (hint) {
            hint.textContent = "Canal assinado · ingestão simulada ativa";
        }
    }

    var liveSimTimers = [];

    function startRealtimeSimulation() {
        stopRealtimeSimulation();
        updateRtStripDom();
        updateReliabilityStrip();
        renderQueueWaitBlock();
        seedActivityLog();
        liveSimTimers.push(
            setInterval(tickRtMicro, 1000)
        );
        liveSimTimers.push(
            setInterval(pushCdcEvent, 2800)
        );
        liveSimTimers.push(
            setInterval(function () {
                mutateStateLight();
                bumpOperatorHoldTimes();
                applyKpiDom();
                syncChartsFromState(true);
                renderOperatorTable();
                renderQueueWaitBlock();
                bumpWeeklyChartSoft();
                nudgeHourlyChart();
                flashKpiTick([
                    "kpiRecebidas",
                    "kpiAtendidas",
                    "kpiFila",
                    "kpiAtendimento",
                ]);
            }, 5200)
        );
    }

    function stopRealtimeSimulation() {
        liveSimTimers.forEach(function (id) {
            clearInterval(id);
        });
        liveSimTimers = [];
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

    function loadDashPrefs() {
        try {
            var raw = localStorage.getItem(DASH_PREFS_KEY);
            if (!raw) return;
            var p = JSON.parse(raw);
            var ps = parseInt(p.opPageSize, 10);
            if ([4, 8, 12, 16].indexOf(ps) !== -1) state.opPageSize = ps;
            if (p.tableDensity === "compact" || p.tableDensity === "comfort") {
                state.tableDensity = p.tableDensity;
            }
            if (
                p.workspace === "balanced" ||
                p.workspace === "executive" ||
                p.workspace === "ops" ||
                p.workspace === "quality"
            ) {
                state.workspace = p.workspace;
            }
            if (
                p.operationalScenario === "normal" ||
                p.operationalScenario === "peak" ||
                p.operationalScenario === "incident"
            ) {
                state.operationalScenario = p.operationalScenario;
            }
            if (p.theme === "light" || p.theme === "dark") state.theme = p.theme;
            if (typeof p.soundEnabled === "boolean") state.soundEnabled = p.soundEnabled;
        } catch (err) {}
    }

    function saveDashPrefs() {
        try {
            localStorage.setItem(
                DASH_PREFS_KEY,
                JSON.stringify({
                    opPageSize: state.opPageSize,
                    tableDensity: state.tableDensity,
                    workspace: state.workspace,
                    operationalScenario: state.operationalScenario,
                    theme: state.theme,
                    soundEnabled: state.soundEnabled,
                })
            );
        } catch (err) {}
    }

    function applyTableDensityUi() {
        var wrap = document.getElementById("opTableWrap");
        var lbl = document.getElementById("btnTableDensityLabel");
        if (wrap) {
            wrap.classList.toggle(
                "table-density-compact",
                state.tableDensity === "compact"
            );
        }
        if (lbl) {
            lbl.textContent =
                state.tableDensity === "compact" ? "Compacto" : "Confortável";
        }
    }

    function toggleTableDensity() {
        state.tableDensity =
            state.tableDensity === "compact" ? "comfort" : "compact";
        applyTableDensityUi();
        saveDashPrefs();
        showToast(
            state.tableDensity === "compact"
                ? "Tabela em modo compacto."
                : "Tabela em modo confortável."
        );
    }

    function pushTimelineEntry(msg, sev) {
        state.timelineEvents.unshift({
            t: Date.now(),
            msg: String(msg || ""),
            sev: sev || "info",
        });
        if (state.timelineEvents.length > 14) {
            state.timelineEvents.length = 14;
        }
        renderTimeline();
    }

    function maybeAppendTimelineEvent() {
        if (Math.random() > 0.07) return;
        var pick = TIMELINE_RANDOM_POOL[randInt(0, TIMELINE_RANDOM_POOL.length - 1)];
        pushTimelineEntry(pick.msg, pick.sev);
    }

    function seedTimeline() {
        var now = Date.now();
        var seeds = [
            { dt: 120000, sev: "info", msg: "Plantão diurno iniciado — baseline de volume carregada." },
            { dt: 520000, sev: "warn", msg: "Pico detectado em skills governamentais (+12% vs média móvel)." },
            { dt: 890000, sev: "info", msg: "Integração CRM retornou 200 em todas as filas monitoradas." },
            { dt: 1340000, sev: "info", msg: "Checklist de qualidade amostral concluído (n=32 atendimentos)." },
            { dt: 1680000, sev: "warn", msg: "Simulação: atraso em fila de saúde — script de voz alternativo ativo." },
            { dt: 2100000, sev: "info", msg: "Exportação agendada de relatório gerencial enfileirada (local)." },
        ];
        state.timelineEvents = seeds.map(function (s) {
            return { t: now - s.dt, msg: s.msg, sev: s.sev };
        });
        renderTimeline();
    }

    function renderTimeline() {
        var ul = document.getElementById("timelineList");
        if (!ul) return;
        if (!state.timelineEvents.length) {
            ul.innerHTML =
                '<li class="timeline-empty">Nenhum evento registrado ainda.</li>';
            return;
        }
        ul.innerHTML = state.timelineEvents
            .map(function (ev) {
                var tm = new Date(ev.t).toLocaleTimeString("pt-BR", {
                    hour12: false,
                });
                var sev = ev.sev || "info";
                return (
                    '<li class="timeline-item sev-' +
                    escapeHtml(sev) +
                    '"><span class="tl-time mono">' +
                    escapeHtml(tm) +
                    '</span><span class="tl-msg">' +
                    escapeHtml(ev.msg) +
                    "</span></li>"
                );
            })
            .join("");
    }

    function updateReliabilityStrip() {
        var lag = document.getElementById("relIngestLag");
        var p95 = document.getElementById("relP95");
        var bud = document.getElementById("relBudget");
        var chk = document.getElementById("relChecksum");
        var bench = document.getElementById("relBenchmark");
        if (lag) lag.textContent = String(Math.round(state.simRelLagMs));
        if (p95) p95.textContent = String(Math.round(state.simRelP95Ms));
        if (bud) {
            bud.textContent = state.simRelBudgetPct.toFixed(1).replace(".", ",");
        }
        if (chk) {
            var hx = (rt.seq >>> 0).toString(16).toUpperCase();
            chk.textContent = ("000000" + hx).slice(-6);
        }
        if (bench) {
            var vy = state.vsYesterdayPct;
            var vyTxt = (vy >= 0 ? "+" : "") + vy.toFixed(1).replace(".", ",") + "%";
            var nsBench = Math.max(88, Math.min(99, state.nivel - 2));
            bench.textContent =
                "Benchmark móvel (sim. 30d): volume " +
                vyTxt +
                " vs média · NS médio " +
                nsBench +
                "% · abandono alvo < 3,5%.";
        }
    }

    function updateInsightsBenchmarkLine() {
        var el = document.getElementById("insightsBenchmarkLine");
        if (!el) return;
        var ans =
            state.recebidas > 0
                ? Math.round((state.atendidas / state.recebidas) * 1000) / 10
                : 0;
        var abd =
            state.recebidas > 0
                ? Math.round(
                      ((state.abandon + state.desist) / state.recebidas) *
                          1000
                  ) / 10
                : 0;
        el.textContent =
            "Ref. período (sim.): taxa de resposta " +
            ans.toFixed(1).replace(".", ",") +
            "% · abandono+desistência " +
            abd.toFixed(1).replace(".", ",") +
            "% · fila " +
            state.fila +
            " · throughput " +
            rt.throughput +
            " evt/s.";
    }

    function buildKpiSummaryText() {
        var lines = [
            "G4F Nexus — resumo operacional (demonstração)",
            "Gerado em: " + new Date().toLocaleString("pt-BR"),
            "Recebidas: " +
                state.recebidas +
                " · Atendidas: " +
                state.atendidas +
                " · Fila: " +
                state.fila +
                " · Em atendimento: " +
                state.emAtend,
            "Abandonadas: " +
                state.abandon +
                " · Desistentes: " +
                state.desist,
            "TMA: " +
                formatHMS(state.tmaSec) +
                " · TME: " +
                formatHMS(state.tmeSec) +
                " · NS: " +
                state.nivel +
                "%",
            "Canal " +
                rt.channel +
                " · latência " +
                Math.round(rt.latencyMs) +
                " ms · saúde " +
                rt.health,
        ];
        return lines.join("\n");
    }

    function copyTextToClipboard(text, onOk, onErr) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(onOk).catch(function () {
                copyTextToClipboardFallback(text, onOk, onErr);
            });
            return;
        }
        copyTextToClipboardFallback(text, onOk, onErr);
    }

    function copyTextToClipboardFallback(text, onOk, onErr) {
        try {
            var ta = document.createElement("textarea");
            ta.value = text;
            ta.setAttribute("readonly", "");
            ta.style.position = "fixed";
            ta.style.left = "-9999px";
            document.body.appendChild(ta);
            ta.select();
            var ok = document.execCommand("copy");
            document.body.removeChild(ta);
            if (ok) onOk();
            else onErr();
        } catch (err) {
            onErr();
        }
    }

    function copyKpiSummaryToClipboard() {
        var body = buildKpiSummaryText();
        copyTextToClipboard(
            body,
            function () {
                showToast("Resumo copiado para a área de transferência.");
            },
            function () {
                showToast("Não foi possível copiar automaticamente.");
            }
        );
    }

    function focusOperatorSearch() {
        var el = document.getElementById("opSearch");
        NexusDash.scrollToId("tituloProd");
        if (el) {
            setTimeout(function () {
                el.focus();
                el.select();
            }, 320);
        }
    }

    function initSessionNoteBar() {
        var ta = document.getElementById("sessionNote");
        var btnSave = document.getElementById("btnSaveSessionNote");
        var togg = document.getElementById("btnToggleSessionNote");
        var body = document.getElementById("sessionNoteBody");
        var hint = document.getElementById("sessionNoteSavedHint");
        if (ta) {
            try {
                ta.value = localStorage.getItem(SESSION_NOTE_KEY) || "";
            } catch (err) {}
        }
        if (togg && body) {
            togg.addEventListener("click", function () {
                var willOpen = body.hidden;
                body.hidden = !willOpen;
                togg.setAttribute("aria-expanded", willOpen ? "true" : "false");
                togg.classList.toggle("note-open", willOpen);
            });
        }
        if (btnSave && ta && hint) {
            btnSave.addEventListener("click", function () {
                try {
                    localStorage.setItem(SESSION_NOTE_KEY, ta.value);
                    hint.textContent =
                        "Salvo às " +
                        new Date().toLocaleTimeString("pt-BR", { hour12: false });
                } catch (err) {
                    hint.textContent = "Não foi possível salvar neste navegador.";
                }
            });
        }
    }

    function initScrollTopFab() {
        var btn = document.getElementById("btnScrollTop");
        if (!btn) return;
        function onScroll() {
            btn.classList.toggle("is-visible", window.scrollY > 400);
        }
        window.addEventListener("scroll", onScroll, { passive: true });
        onScroll();
        btn.addEventListener("click", function () {
            window.scrollTo({ top: 0, behavior: "smooth" });
        });
    }

    function initOnboardBanner() {
        var banner = document.getElementById("onboardBanner");
        var btn = document.getElementById("btnDismissOnboard");
        if (!banner) return;
        try {
            if (localStorage.getItem(ONBOARD_KEY) === "1") return;
        } catch (e) {}
        banner.hidden = false;
        if (btn) {
            btn.addEventListener("click", function () {
                banner.hidden = true;
                try {
                    localStorage.setItem(ONBOARD_KEY, "1");
                } catch (e) {}
            });
        }
    }

    function initMobileBottomNav() {
        var nav = document.getElementById("mobileBottomNav");
        if (!nav) return;
        var sectionMap = [
            { id: "sectionExec", mnav: "sectionExec" },
            { id: "kpiDeck", mnav: "kpiDeck" },
            { id: "sectionChamados", mnav: "sectionChamados" },
            { id: "sectionInsights", mnav: "sectionInsights" },
        ];

        function setActiveMbn(mnav) {
            nav.querySelectorAll(".mbn-item").forEach(function (b) {
                var on = b.getAttribute("data-mnav") === mnav;
                b.classList.toggle("mbn-active", on);
                if (on) b.setAttribute("aria-current", "page");
                else b.removeAttribute("aria-current");
            });
        }

        nav.addEventListener("click", function (e) {
            var btn = e.target.closest("[data-mnav]");
            if (!btn) return;
            var target = btn.getAttribute("data-mnav");
            if (target === "menu") {
                NexusDash.openNavDrawer();
                return;
            }
            NexusDash.scrollToId(target);
            setActiveMbn(target);
        });

        if (typeof IntersectionObserver !== "undefined") {
            var io = new IntersectionObserver(
                function (entries) {
                    var best = null;
                    entries.forEach(function (en) {
                        if (en.isIntersecting) best = en.target;
                    });
                    if (best) {
                        var m = best.getAttribute("data-mnav-anchor");
                        if (m) setActiveMbn(m);
                    }
                },
                { root: null, rootMargin: "-35% 0px -50% 0px", threshold: 0.02 }
            );
            sectionMap.forEach(function (s) {
                var el = document.getElementById(s.id);
                if (!el) return;
                el.setAttribute("data-mnav-anchor", s.mnav);
                io.observe(el);
            });
        }
    }

    function computePulseScore() {
        var abdRate =
            state.recebidas > 0
                ? (state.abandon + state.desist) / state.recebidas
                : 0;
        var filaNorm = clamp(state.fila / 22, 0, 1);
        var latNorm = clamp((rt.latencyMs - 28) / 75, 0, 1);
        var nsGap = clamp((96 - state.nivel) / 12, 0, 1);
        var hp =
            rt.health === "degraded" ? 10 : rt.health === "down" ? 22 : 0;
        var score =
            100 -
            filaNorm * 20 -
            abdRate * 110 -
            nsGap * 28 -
            latNorm * 12 -
            hp;
        return clamp(Math.round(score), 0, 100);
    }

    function updateExecPulseScore() {
        var sc = computePulseScore();
        var val = document.getElementById("execPulse");
        var hint = document.getElementById("execPulseHint");
        var card = document.getElementById("execPulseCard");
        if (val) val.textContent = String(sc);
        var tier = sc >= 78 ? "ok" : sc >= 55 ? "warn" : "crit";
        if (card) card.setAttribute("data-pulse-tier", tier);
        if (hint) {
            hint.textContent =
                tier === "ok"
                    ? "Operação dentro da zona de conforto (sim.)."
                    : tier === "warn"
                    ? "Atenção: um ou mais vetores pressionando o índice."
                    : "Pressão elevada — priorize fila, abandono ou canal.";
        }
        recordPulseHistory(sc);
    }

    function recordPulseHistory(score) {
        if (!state.pulseHistory) state.pulseHistory = [];
        var sc = typeof score === "number" ? score : computePulseScore();
        var last = state.pulseHistory[state.pulseHistory.length - 1];
        if (last && Date.now() - last.t < 8000 && last.v === sc) return;
        state.pulseHistory.push({ t: Date.now(), v: sc });
        if (state.pulseHistory.length > 24) state.pulseHistory.shift();
    }

    function seedPulseHistory() {
        if (state.pulseHistory.length >= 6) return;
        var now = Date.now();
        var base = computePulseScore();
        for (var i = 11; i >= 0; i--) {
            state.pulseHistory.push({
                t: now - i * 300000,
                v: clamp(base + randInt(-12, 8), 35, 98),
            });
        }
    }

    function triggerSyncPulse() {
        var bar = document.querySelector(".toolbar-strip");
        if (!bar) return;
        bar.classList.remove("sync-pulse");
        void bar.offsetWidth;
        bar.classList.add("sync-pulse");
        setTimeout(function () {
            bar.classList.remove("sync-pulse");
        }, 720);
    }

    function formatSignedInt(n) {
        if (!n) return "—";
        var t = n > 0 ? "+" + n : String(n);
        return t.replace(".", ",");
    }

    function formatSignedSec(deltaSec) {
        if (!deltaSec) return "—";
        var s = deltaSec > 0 ? "+" : "";
        if (Math.abs(deltaSec) < 60) return s + deltaSec + "s";
        var m = Math.round(deltaSec / 60);
        return s + m + " min";
    }

    function formatSignedPctPoints(delta) {
        if (!delta) return "—";
        var s = delta > 0 ? "+" : "";
        return s + delta.toFixed(1).replace(".", ",") + " p.p.";
    }

    function setDeltaEl(id, text, dir) {
        var el = document.getElementById(id);
        if (!el) return;
        el.textContent = text;
        el.className =
            "kpi-delta mono" +
            (dir === "up"
                ? " delta-up"
                : dir === "down"
                ? " delta-down"
                : " delta-neutral");
    }

    function clearKpiDeltas() {
        [
            "deltaRecebidas",
            "deltaAtendidas",
            "deltaFila",
            "deltaAtendimento",
            "deltaAbandon",
            "deltaDesist",
            "deltaTma",
            "deltaTme",
            "deltaNivel",
        ].forEach(function (id) {
            setDeltaEl(id, "", "neutral");
        });
    }

    function updateKpiDeltas(prev) {
        if (!prev) {
            clearKpiDeltas();
            return;
        }
        function dirForFila(d) {
            if (!d) return "neutral";
            return d > 0 ? "up" : "down";
        }
        function dirForGood(d) {
            if (!d) return "neutral";
            return d > 0 ? "up" : "down";
        }
        function dirForBad(d) {
            if (!d) return "neutral";
            return d > 0 ? "up" : "down";
        }
        function dirForTime(d) {
            if (!d) return "neutral";
            return d > 0 ? "up" : "down";
        }
        var dr = state.recebidas - prev.recebidas;
        setDeltaEl("deltaRecebidas", formatSignedInt(dr), dirForGood(dr));
        var da = state.atendidas - prev.atendidas;
        setDeltaEl("deltaAtendidas", formatSignedInt(da), dirForGood(da));
        var df = state.fila - prev.fila;
        setDeltaEl("deltaFila", formatSignedInt(df), dirForFila(df));
        var de = state.emAtend - prev.emAtend;
        setDeltaEl("deltaAtendimento", formatSignedInt(de), dirForFila(de));
        var dab = state.abandon - prev.abandon;
        setDeltaEl("deltaAbandon", formatSignedInt(dab), dirForBad(dab));
        var dd = state.desist - prev.desist;
        setDeltaEl("deltaDesist", formatSignedInt(dd), dirForBad(dd));
        var dtma = state.tmaSec - prev.tmaSec;
        setDeltaEl("deltaTma", formatSignedSec(dtma), dirForTime(dtma));
        var dtme = state.tmeSec - prev.tmeSec;
        setDeltaEl("deltaTme", formatSignedSec(dtme), dirForTime(dtme));
        var dn = state.nivel - prev.nivel;
        setDeltaEl("deltaNivel", formatSignedPctPoints(dn), dn >= 0 ? "up" : "down");
    }

    function updateKpiInsightTitles(prev) {
        var deck = document.getElementById("kpiDeck");
        if (!deck || !prev) return;
        var hint =
            "Variação vs. ciclo anterior (~5s). Clique para detalhe simulado.";
        deck.querySelectorAll(".kpi-card[data-drill]").forEach(function (c) {
            c.setAttribute("title", hint);
        });
    }

    var WS_ORDER = ["balanced", "executive", "ops", "quality"];

    function applyWorkspacePreset(ws, silent) {
        state.workspace = ws;
        var shell = document.querySelector(".dashboard-shell");
        if (shell) {
            WS_ORDER.forEach(function (w) {
                shell.classList.remove("ws-" + w);
            });
            shell.classList.add("ws-" + ws);
        }
        document.querySelectorAll(".ws-chip").forEach(function (btn) {
            var active = btn.getAttribute("data-ws") === ws;
            btn.classList.toggle("ws-chip-active", active);
            btn.setAttribute("aria-pressed", active ? "true" : "false");
        });
        var hint = document.getElementById("workspaceHint");
        if (hint) {
            hint.textContent =
                ws === "balanced"
                    ? "Layout equilibrado para overview completo."
                    : ws === "executive"
                    ? "KPIs e metas em evidência · ingestão reduzida visualmente."
                    : ws === "ops"
                    ? "CDC e observabilidade em destaque."
                    : "SLAs e distribuição priorizados.";
        }
        saveDashPrefs();
        if (!silent) {
            showToast(
                ws === "balanced"
                    ? "Perfil: balanceado."
                    : ws === "executive"
                    ? "Perfil: executivo."
                    : ws === "ops"
                    ? "Perfil: operações."
                    : "Perfil: qualidade."
            );
        }
    }

    function cycleWorkspace() {
        var i = WS_ORDER.indexOf(state.workspace);
        if (i < 0) i = 0;
        var next = WS_ORDER[(i + 1) % WS_ORDER.length];
        applyWorkspacePreset(next, false);
    }

    function initWorkspaceStrip() {
        document.querySelectorAll(".ws-chip").forEach(function (btn) {
            btn.addEventListener("click", function () {
                var ws = btn.getAttribute("data-ws");
                if (!ws) return;
                applyWorkspacePreset(ws, false);
            });
        });
    }

    function buildExecutiveSnapshotPlainText() {
        var sc = computePulseScore();
        var lines = buildKpiSummaryText().split("\n");
        lines.push("Índice pulse: " + sc + "/100");
        lines.push("Perfil ativo: " + state.workspace);
        try {
            var note = (localStorage.getItem(SESSION_NOTE_KEY) || "").trim();
            if (note) {
                lines.push(
                    "Notas (trecho): " + note.slice(0, 220) + (note.length > 220 ? "…" : "")
                );
            }
        } catch (err) {}
        return lines.join("\n");
    }

    function buildExecutiveSnapshotHtml() {
        var sc = computePulseScore();
        var tier =
            sc >= 78 ? "Excelente" : sc >= 55 ? "Atenção" : "Crítico (sim.)";
        var note = "";
        try {
            note = (localStorage.getItem(SESSION_NOTE_KEY) || "").trim();
        } catch (err) {}
        var noteBlock = note
            ? "<p class=\"snap-note\"><strong>Notas da sessão</strong> — " +
              escapeHtml(note.slice(0, 400)) +
              (note.length > 400 ? "…" : "") +
              "</p>"
            : "<p class=\"snap-note snap-note-empty\">Nenhuma nota da sessão salva.</p>";
        var tl = (state.timelineEvents || []).slice(0, 4);
        var tlHtml = tl.length
            ? "<ul class=\"snap-tl\">" +
              tl
                  .map(function (ev) {
                      var tm = new Date(ev.t).toLocaleTimeString("pt-BR", {
                          hour12: false,
                      });
                      return (
                          "<li><span class=\"mono\">" +
                          escapeHtml(tm) +
                          "</span> — " +
                          escapeHtml(ev.msg) +
                          "</li>"
                      );
                  })
                  .join("") +
              "</ul>"
            : "<p class=\"snap-muted\">Sem eventos na linha do tempo.</p>";
        return (
            "<div class=\"snap-grid\">" +
            "<div class=\"snap-tile\"><span class=\"snap-k\">Pulse</span>" +
            "<span class=\"snap-v\">" +
            sc +
            "/100</span><span class=\"snap-sub\">" +
            escapeHtml(tier) +
            "</span></div>" +
            "<div class=\"snap-tile\"><span class=\"snap-k\">NS</span>" +
            "<span class=\"snap-v\">" +
            state.nivel +
            "%</span><span class=\"snap-sub\">meta 95%</span></div>" +
            "<div class=\"snap-tile\"><span class=\"snap-k\">Fila</span>" +
            "<span class=\"snap-v\">" +
            state.fila +
            "</span><span class=\"snap-sub\">em espera</span></div>" +
            "<div class=\"snap-tile\"><span class=\"snap-k\">Canal</span>" +
            "<span class=\"snap-v mono\">" +
            escapeHtml(rt.channel) +
            "</span><span class=\"snap-sub\">" +
            escapeHtml(rt.health) +
            " · " +
            Math.round(rt.latencyMs) +
            " ms</span></div>" +
            "</div>" +
            "<div class=\"snap-row2\">" +
            "<div><span class=\"snap-k\">Volume</span>" +
            "<p class=\"snap-p\">Recebidas <strong>" +
            state.recebidas +
            "</strong> · Atendidas <strong>" +
            state.atendidas +
            "</strong> · Em atendimento <strong>" +
            state.emAtend +
            "</strong></p></div>" +
            "<div><span class=\"snap-k\">Tempos</span>" +
            "<p class=\"snap-p mono\">TMA " +
            formatHMS(state.tmaSec) +
            " · TME " +
            formatHMS(state.tmeSec) +
            "</p></div>" +
            "</div>" +
            noteBlock +
            "<p class=\"snap-k\">Tendência do índice pulse (sessão)</p>" +
            "<div class=\"snap-trend-wrap\"><canvas id=\"snapshotTrendChart\" aria-label=\"Gráfico de tendência pulse\"></canvas></div>" +
            "<p class=\"snap-k\">Linha do tempo (amostra)</p>" +
            tlHtml +
            "<p class=\"snap-foot\">Demonstração local · " +
            escapeHtml(new Date().toLocaleString("pt-BR")) +
            "</p>"
        );
    }

    function destroySnapshotTrendChart() {
        if (charts.snapshotTrend) {
            charts.snapshotTrend.destroy();
            charts.snapshotTrend = null;
        }
    }

    function initSnapshotTrendChart() {
        destroySnapshotTrendChart();
        var canvas = document.getElementById("snapshotTrendChart");
        if (!canvas || !window.Chart) return;
        var hist = state.pulseHistory.slice();
        if (hist.length < 2) seedPulseHistory();
        hist = state.pulseHistory.slice();
        var labels = hist.map(function (p) {
            return new Date(p.t).toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
            });
        });
        var data = hist.map(function (p) {
            return p.v;
        });
        var isLight = document.body.classList.contains("theme-light");
        charts.snapshotTrend = new Chart(canvas, {
            type: "line",
            data: {
                labels: labels,
                datasets: [
                    {
                        label: "Pulse",
                        data: data,
                        borderColor: isLight ? "#0d9488" : "#5eead4",
                        backgroundColor: isLight
                            ? "rgba(13, 148, 136, 0.12)"
                            : "rgba(94, 234, 212, 0.12)",
                        fill: true,
                        tension: 0.35,
                        pointRadius: 3,
                        pointHoverRadius: 5,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: {
                        min: 0,
                        max: 100,
                        ticks: { color: isLight ? "#475569" : AXIS_TICK },
                        grid: { color: isLight ? "rgba(0,0,0,0.06)" : AXIS_GRID },
                    },
                    x: {
                        ticks: { maxTicksLimit: 8, color: isLight ? "#475569" : AXIS_TICK },
                        grid: { display: false },
                    },
                },
            },
        });
    }

    function closeExecutiveSnapshotModal() {
        var m = document.getElementById("snapshotModal");
        if (m) m.classList.remove("active");
        destroySnapshotTrendChart();
    }

    function openExecutiveSnapshotModal() {
        closeCommandPalette();
        closeDrillModal();
        closeHelpModal();
        var m = document.getElementById("snapshotModal");
        var b = document.getElementById("snapshotModalBody");
        if (b) b.innerHTML = buildExecutiveSnapshotHtml();
        if (m) m.classList.add("active");
        setTimeout(initSnapshotTrendChart, 80);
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
            stopRealtimeSimulation();
            localStorage.removeItem("g4fLoggedIn");
            localStorage.removeItem("g4f_user");
            localStorage.removeItem("g4f_login_time");
            window.location.href = "index.html";
        });
    };

    Chart.defaults.font.family =
        "'Plus Jakarta Sans', 'Roboto', 'Orbitron', sans-serif";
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
                color: { value: ["#5eead4", "#38bdf8", "#94a3b8"] },
                shape: { type: "circle" },
                opacity: { value: 0.28, random: true },
                size: { value: 2, random: true },
                line_linked: {
                    enable: true,
                    distance: 145,
                    color: "#64748b",
                    opacity: 0.06,
                    width: 1,
                },
                move: {
                    enable: true,
                    speed: 0.75,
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
                            "#34d399",
                            "#fbbf24",
                            "#fb923c",
                            "#38bdf8",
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
                            "#818cf8",
                            "#38bdf8",
                            "#34d399",
                            "#fbbf24",
                            "#fb7185",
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
                        backgroundColor: ["#34d399", "#475569"],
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
                        backgroundColor: ["#5eead4", "#64748b"],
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
                font: { size: 11, family: "'Plus Jakarta Sans', sans-serif" },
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
                        borderColor: "#5eead4",
                        backgroundColor: "rgba(94, 234, 212, 0.12)",
                        borderWidth: 2,
                        tension: 0.25,
                        pointRadius: 4,
                        pointBackgroundColor: "#5eead4",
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
                            "#5eead4",
                            "rgba(15, 23, 42, 0.92)",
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
            {
                name: "Lucas Mendes Alves (1044)",
                recv: 121,
                ans: 118,
                out: 36,
                lost: 2,
                talk: "03:55:01",
                pause: "00:38:22",
            },
            {
                name: "Patricia Nogueira Reis (1177)",
                recv: 103,
                ans: 101,
                out: 31,
                lost: 2,
                talk: "03:12:50",
                pause: "00:19:44",
            },
        ];
    }

    function getFilteredOperators() {
        var q = (
            document.getElementById("opSearch") &&
            document.getElementById("opSearch").value.trim().toLowerCase()
        ) || "";
        return state.operators.filter(function (op) {
            if (!q) return true;
            return op.name.toLowerCase().indexOf(q) !== -1;
        });
    }

    function getSortedOperatorsList() {
        var rows = getFilteredOperators();
        var key = state.opSortKey;
        var dir = state.opSortDir;
        rows.sort(function (a, b) {
            var av = a[key];
            var bv = b[key];
            if (typeof av === "string") {
                av = hmsToSec(av);
                bv = hmsToSec(bv);
            }
            if (av === bv) return 0;
            return av > bv ? dir : -dir;
        });
        return rows;
    }

    function renderOperatorCards(rows) {
        var host = document.getElementById("opCardsList");
        if (!host) return;
        if (!rows.length) {
            host.innerHTML =
                '<p class="op-cards-empty">Nenhum operador nesta página.</p>';
            return;
        }
        host.innerHTML = rows
            .map(function (r) {
                var pct = r.recv
                    ? Math.round((r.ans / r.recv) * 1000) / 10
                    : 0;
                return (
                    '<article class="op-card"><header class="op-card-head">' +
                    '<h4 class="op-card-name">' +
                    escapeHtml(r.name) +
                    '</h4><span class="op-card-pct mono">' +
                    pct +
                    '% ef.</span></header><dl class="op-card-grid">' +
                    '<div><dt>Receb.</dt><dd class="mono">' +
                    r.recv +
                    '</dd></div><div><dt>Atend.</dt><dd class="mono">' +
                    r.ans +
                    '</dd></div><div><dt>Realiz.</dt><dd class="mono">' +
                    r.out +
                    '</dd></div><div><dt>Perd.</dt><dd class="mono">' +
                    r.lost +
                    '</dd></div><div class="op-card-wide"><dt>Em atend.</dt><dd class="mono">' +
                    escapeHtml(r.talk) +
                    '</dd></div><div class="op-card-wide"><dt>Pausa</dt><dd class="mono">' +
                    escapeHtml(r.pause) +
                    "</dd></div></dl></article>"
                );
            })
            .join("");
    }

    function renderOperatorTable() {
        var tbody = document.querySelector("#operatorTable tbody");
        if (!tbody) return;
        var allRows = getSortedOperatorsList();
        var ps = state.opPageSize;
        var totalPages = Math.max(1, Math.ceil(allRows.length / ps));
        if (state.opPage > totalPages - 1) state.opPage = totalPages - 1;
        if (state.opPage < 0) state.opPage = 0;
        var start = state.opPage * ps;
        var rows = allRows.slice(start, start + ps);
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
                    escapeHtml(r.talk) +
                    "</td><td>" +
                    escapeHtml(r.pause) +
                    "</td></tr>"
                );
            })
            .join("");
        renderOperatorCards(rows);
        var hint = document.getElementById("opCountHint");
        if (hint) {
            hint.textContent =
                allRows.length +
                (allRows.length === 1 ? " operador" : " operadores") +
                (document.getElementById("opSearch") &&
                document.getElementById("opSearch").value.trim()
                    ? " (filtrado)"
                    : "");
        }
        var meta = document.getElementById("opPagerMeta");
        if (meta) {
            meta.textContent =
                "Pág. " +
                (state.opPage + 1) +
                "/" +
                totalPages +
                " · " +
                allRows.length +
                " linhas";
        }
        var prev = document.getElementById("opPrev");
        var next = document.getElementById("opNext");
        if (prev) prev.disabled = state.opPage <= 0;
        if (next) next.disabled = state.opPage >= totalPages - 1;
    }

    function bindOperatorTableSort() {
        document.querySelectorAll(".sortable-head").forEach(function (th) {
            th.addEventListener("click", function () {
                var k = th.getAttribute("data-sort");
                if (!k) return;
                if (state.opSortKey === k) {
                    state.opSortDir = -state.opSortDir;
                } else {
                    state.opSortKey = k;
                    state.opSortDir = -1;
                }
                state.opPage = 0;
                document.querySelectorAll(".sortable-head").forEach(function (x) {
                    x.classList.remove("sorted-asc", "sorted-desc");
                });
                th.classList.add(
                    state.opSortDir > 0 ? "sorted-asc" : "sorted-desc"
                );
                renderOperatorTable();
            });
        });
        var prev = document.getElementById("opPrev");
        var next = document.getElementById("opNext");
        if (prev) {
            prev.addEventListener("click", function () {
                if (state.opPage > 0) {
                    state.opPage--;
                    renderOperatorTable();
                }
            });
        }
        if (next) {
            next.addEventListener("click", function () {
                state.opPage++;
                renderOperatorTable();
            });
        }
    }

    function updateExecutiveStrip() {
        var raw = localStorage.getItem("g4f_login_time");
        var startMs = raw ? parseInt(raw, 10) : Date.now();
        if (!startMs || startMs > Date.now()) startMs = Date.now();
        var sec = Math.floor((Date.now() - startMs) / 1000);
        var el = document.getElementById("execSession");
        if (el) el.textContent = formatHMS(sec);
        var vs = document.getElementById("execVsYesterday");
        if (vs) {
            var p = state.vsYesterdayPct;
            var txt = (p >= 0 ? "+" : "") + p.toFixed(1).replace(".", ",") + "%";
            vs.textContent = txt;
            vs.className = "exec-value " + (p >= 0 ? "exec-vs-up" : "exec-vs-down");
        }
        var up = document.getElementById("execUptime");
        if (up) {
            up.textContent = state.uptimePct.toFixed(2).replace(".", ",") + "%";
        }
        var ag = document.getElementById("execAgents");
        if (ag) ag.textContent = String(state.activeAgents);
        updateExecPulseScore();
    }

    function updateSlaWidgets() {
        var nsTarget = 95;
        var nsCur = state.nivel;
        var nsEl = document.getElementById("slaNsCur");
        var nsT = document.getElementById("slaNsTarget");
        var nsBar = document.getElementById("slaNsBar");
        if (nsEl) nsEl.textContent = String(nsCur);
        if (nsT) nsT.textContent = String(nsTarget);
        if (nsBar) {
            nsBar.style.width = Math.min(100, (nsCur / nsTarget) * 100) + "%";
            nsBar.className =
                "sla-fill " +
                (nsCur >= nsTarget ? "sla-fill-ok" : "sla-fill-warn");
        }
        var ansRate =
            state.recebidas > 0
                ? Math.round((state.atendidas / state.recebidas) * 1000) / 10
                : 0;
        var ansEl = document.getElementById("slaAnsRate");
        var ansBar = document.getElementById("slaAnsBar");
        if (ansEl) ansEl.textContent = ansRate.toFixed(1).replace(".", ",") + "%";
        if (ansBar) {
            ansBar.style.width = Math.min(100, ansRate) + "%";
            ansBar.className =
                "sla-fill " + (ansRate >= 92 ? "sla-fill-ok" : "sla-fill-warn");
        }
        var abd =
            state.recebidas > 0
                ? ((state.abandon + state.desist) / state.recebidas) * 100
                : 0;
        var abdEl = document.getElementById("slaAbdRate");
        var abdBar = document.getElementById("slaAbdBar");
        if (abdEl) abdEl.textContent = abd.toFixed(1).replace(".", ",") + "%";
        if (abdBar) {
            abdBar.style.width = Math.min(100, abd * 4) + "%";
            abdBar.className =
                "sla-fill " +
                (abd <= 5 ? "sla-fill-ok" : abd <= 9 ? "sla-fill-warn" : "sla-fill-bad");
        }
    }

    function updateQueueRankList() {
        var ul = document.getElementById("queueRankList");
        if (!ul) return;
        var labels = state.queueLabels.slice();
        var weights = labels.map(function () {
            return 6 + Math.random() * 14;
        });
        var sum = weights.reduce(function (a, b) {
            return a + b;
        }, 0);
        var items = labels.map(function (name, i) {
            return {
                name: name,
                pct: (weights[i] / sum) * 100,
            };
        });
        items.sort(function (a, b) {
            return b.pct - a.pct;
        });
        ul.innerHTML = items
            .map(function (it) {
                var w = it.pct.toFixed(1).replace(".", ",") + "%";
                return (
                    "<li><span class=\"rank-name\">" +
                    escapeHtml(it.name) +
                    "</span><span class=\"rank-pct\">" +
                    w +
                    "</span><span></span><span class=\"rank-track\"><span class=\"rank-fill\" style=\"width:" +
                    Math.min(100, it.pct * 1.15).toFixed(1) +
                    '%"></span></span></li>'
                );
            })
            .join("");
    }

    function seedHourlyIfNeeded() {
        if (state.hourlyRecv.length >= 24) return;
        state.hourlyRecv = [];
        var base = 42;
        for (var i = 0; i < 24; i++) {
            state.hourlyRecv.push(
                Math.round(base + Math.sin(i / 3.2) * 18 + (Math.random() - 0.5) * 12)
            );
        }
    }

    function initHourlySpark() {
        var ctx = document.getElementById("chartHourly");
        if (!ctx) return;
        seedHourlyIfNeeded();
        var labels = [];
        for (var h = 0; h < 24; h++) {
            labels.push(pad2(h) + "h");
        }
        charts.hourly = new Chart(ctx, {
            type: "line",
            data: {
                labels: labels,
                datasets: [
                    {
                        label: "Recebidas",
                        data: state.hourlyRecv.slice(),
                        borderColor: "#5eead4",
                        backgroundColor: "rgba(94, 234, 212, 0.14)",
                        fill: true,
                        tension: 0.35,
                        pointRadius: 0,
                        pointHoverRadius: 6,
                        pointHitRadius: 10,
                        borderWidth: 2,
                    },
                ],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: "index", intersect: false },
                plugins: { legend: { display: false }, tooltip: { enabled: true } },
                scales: {
                    x: {
                        ticks: { maxTicksLimit: 8, color: AXIS_TICK },
                        grid: { color: AXIS_GRID },
                    },
                    y: {
                        beginAtZero: true,
                        ticks: { color: AXIS_TICK },
                        grid: { color: AXIS_GRID },
                    },
                },
            },
        });
    }

    function nudgeHourlyChart() {
        if (!charts.hourly || !state.hourlyRecv.length) return;
        var d = charts.hourly.data.datasets[0].data;
        d.shift();
        var last = d.length ? d[d.length - 1] : 40;
        d.push(
            Math.max(
                14,
                Math.round(last + (Math.random() - 0.48) * 22)
            )
        );
        state.hourlyRecv = d.slice();
        charts.hourly.update();
    }

    function updateLastSyncRelative() {
        var el = document.getElementById("lastSyncRel");
        if (!el || !state.lastSyncMs) return;
        var sec = Math.max(0, Math.floor((Date.now() - state.lastSyncMs) / 1000));
        if (sec < 2) el.textContent = "agora";
        else if (sec < 60) el.textContent = "há " + sec + "s";
        else if (sec < 3600)
            el.textContent = "há " + Math.floor(sec / 60) + " min";
        else el.textContent = "há " + Math.floor(sec / 3600) + " h";
    }

    function openDrillModal(title, html) {
        var m = document.getElementById("drillModal");
        var t = document.getElementById("drillModalTitle");
        var b = document.getElementById("drillModalBody");
        if (t) t.textContent = title;
        if (b) b.innerHTML = html;
        if (m) m.classList.add("active");
    }

    function closeDrillModal() {
        var m = document.getElementById("drillModal");
        if (m) m.classList.remove("active");
    }

    function openHelpModal() {
        var m = document.getElementById("helpModal");
        if (m) m.classList.add("active");
    }

    function closeHelpModal() {
        var m = document.getElementById("helpModal");
        if (m) m.classList.remove("active");
    }

    function closeCommandPalette() {
        var bg = document.getElementById("commandPaletteBackdrop");
        var inp = document.getElementById("commandInput");
        if (bg) {
            bg.classList.remove("cp-open");
            bg.setAttribute("aria-hidden", "true");
        }
        if (inp) inp.value = "";
        document.body.classList.remove("command-palette-on");
    }

    function openCommandPalette() {
        closeDrawers();
        closeDrillModal();
        closeHelpModal();
        var bg = document.getElementById("commandPaletteBackdrop");
        if (bg) {
            bg.classList.add("cp-open");
            bg.setAttribute("aria-hidden", "false");
        }
        document.body.classList.add("command-palette-on");
        setTimeout(function () {
            var inp = document.getElementById("commandInput");
            if (inp) {
                inp.focus();
                inp.select();
            }
            commandSelectedIndex = 0;
            renderCommandList((inp && inp.value) || "");
        }, 16);
    }

    function toggleCommandPalette() {
        var bg = document.getElementById("commandPaletteBackdrop");
        if (bg && bg.classList.contains("cp-open")) closeCommandPalette();
        else openCommandPalette();
    }

    var commandSelectedIndex = 0;

    function getCommandItems() {
        return [
            {
                id: "sync",
                label: "Sincronizar métricas",
                kw: "sinc atual refresh reload",
                icon: "fa-rotate",
                run: function () {
                    NexusDash.refreshAll(true);
                },
            },
            {
                id: "help",
                label: "Ajuda e atalhos",
                kw: "help ajuda atalho",
                icon: "fa-circle-question",
                run: openHelpModal,
            },
            {
                id: "palette",
                label: "Fechar esta paleta",
                kw: "fechar close esc sair",
                icon: "fa-xmark",
                run: closeCommandPalette,
            },
            {
                id: "focus",
                label: "Alternar modo foco (KPIs)",
                kw: "foco focus kpi",
                icon: "fa-crosshairs",
                run: function () {
                    var shell = document.querySelector(".dashboard-shell");
                    state.focusMode = !state.focusMode;
                    if (shell) shell.classList.toggle("focus-mode", state.focusMode);
                    showToast(
                        state.focusMode
                            ? "Modo foco ativado."
                            : "Modo foco desativado."
                    );
                },
            },
            {
                id: "eco",
                label: "Alternar Eco FX",
                kw: "eco fx partículas video",
                icon: "fa-leaf",
                run: function () {
                    var t = document.getElementById("reduceFxToggle");
                    if (t) {
                        t.checked = !t.checked;
                        t.dispatchEvent(new Event("change"));
                    }
                },
            },
            {
                id: "csv",
                label: "Exportar operadores (CSV)",
                kw: "csv export tabela",
                icon: "fa-file-csv",
                run: exportOperatorsCsv,
            },
            {
                id: "json",
                label: "Exportar instantâneo JSON",
                kw: "json snapshot painel",
                icon: "fa-file-code",
                run: exportDashboardJson,
            },
            {
                id: "cdc",
                label: "Exportar feed CDC (JSON)",
                kw: "cdc stream log",
                icon: "fa-stream",
                run: exportCdcJson,
            },
            {
                id: "go-exec",
                label: "Ir para resumo executivo",
                kw: "exec resumo topo",
                icon: "fa-gauge-high",
                run: function () {
                    NexusDash.scrollToId("sectionExec");
                },
            },
            {
                id: "go-extra",
                label: "Ir para alertas e ações rápidas",
                kw: "alerta prioridade ranking ações extras bolt",
                icon: "fa-bolt",
                run: function () {
                    NexusDash.scrollToId("sectionInsightsExtra");
                },
            },
            {
                id: "go-chamados",
                label: "Ir para central de chamados",
                kw: "chamado ticket envio recebimento protocolo",
                icon: "fa-ticket",
                run: function () {
                    NexusDash.scrollToId("sectionChamados");
                },
            },
            {
                id: "sim-ch-in",
                label: "Simular chamado recebido",
                kw: "chamado receber inbox simular",
                icon: "fa-inbox",
                run: function () {
                    simulateIncomingChamado();
                    NexusDash.scrollToId("sectionChamados");
                },
            },
            {
                id: "go-live",
                label: "Ir para WebSocket simulado",
                kw: "websocket api live integração conectar",
                icon: "fa-plug-circle-bolt",
                run: function () {
                    NexusDash.scrollToId("sectionLiveApi");
                },
            },
            {
                id: "ws-connect",
                label: "Conectar WebSocket (sim.)",
                kw: "conectar stream live socket",
                icon: "fa-link",
                run: function () {
                    if (window.NexusLive) {
                        NexusLive.setAutoReconnect(true);
                        NexusLive.connect(
                            document.getElementById("liveWsUrl") &&
                                document.getElementById("liveWsUrl").value
                        );
                        NexusDash.scrollToId("sectionLiveApi");
                    }
                },
            },
            {
                id: "toggle-theme",
                label: "Alternar tema claro/escuro",
                kw: "tema dark light modo",
                icon: "fa-sun",
                run: toggleTheme,
            },
            {
                id: "go-insights",
                label: "Ir para metas e volume",
                kw: "sla meta volume insights",
                icon: "fa-bullseye",
                run: function () {
                    NexusDash.scrollToId("sectionInsights");
                },
            },
            {
                id: "go-op",
                label: "Ir para produtividade (operadores)",
                kw: "operador tabela prod",
                icon: "fa-table",
                run: function () {
                    NexusDash.scrollToId("tituloProd");
                },
            },
            {
                id: "go-week",
                label: "Ir para gráfico semanal",
                kw: "semana semanal chart",
                icon: "fa-chart-area",
                run: function () {
                    NexusDash.scrollToId("tituloSemana");
                },
            },
            {
                id: "go-obs",
                label: "Ir para observabilidade",
                kw: "obs confiabilidade timeline pipeline",
                icon: "fa-heart-pulse",
                run: function () {
                    NexusDash.scrollToId("sectionObsPulse");
                },
            },
            {
                id: "go-notes",
                label: "Ir para notas da sessão",
                kw: "notas plantão lembrete",
                icon: "fa-note-sticky",
                run: function () {
                    NexusDash.scrollToId("sectionSessionNote");
                    var body = document.getElementById("sessionNoteBody");
                    var togg = document.getElementById("btnToggleSessionNote");
                    if (body && body.hidden && togg) {
                        togg.click();
                    }
                },
            },
            {
                id: "copy-sum",
                label: "Copiar resumo dos KPIs",
                kw: "copiar clipboard resumo texto",
                icon: "fa-copy",
                run: copyKpiSummaryToClipboard,
            },
            {
                id: "op-focus",
                label: "Focar busca de operadores",
                kw: "busca operador matricula alt o",
                icon: "fa-search",
                run: focusOperatorSearch,
            },
            {
                id: "density",
                label: "Alternar densidade da tabela",
                kw: "compacto confortável tabela",
                icon: "fa-table",
                run: toggleTableDensity,
            },
            {
                id: "snapshot",
                label: "Abrir snapshot executivo",
                kw: "relatorio executivo resumo modal",
                icon: "fa-file-lines",
                run: openExecutiveSnapshotModal,
            },
            {
                id: "ws-cycle",
                label: "Alternar perfil de visualização",
                kw: "workspace perfil layout",
                icon: "fa-layer-group",
                run: cycleWorkspace,
            },
            {
                id: "alerts",
                label: "Abrir central de alertas",
                kw: "alerta bell notif",
                icon: "fa-bell",
                run: function () {
                    NexusDash.toggleAlertsDrawer();
                },
            },
        ];
    }

    function filterCommands(query) {
        var q = String(query || "")
            .trim()
            .toLowerCase();
        var items = getCommandItems();
        if (!q) return items.slice();
        return items.filter(function (it) {
            var blob = (it.label + " " + it.kw).toLowerCase();
            return blob.indexOf(q) !== -1;
        });
    }

    function renderCommandList(query) {
        var ul = document.getElementById("commandList");
        if (!ul) return;
        var list = filterCommands(query);
        if (commandSelectedIndex >= list.length) commandSelectedIndex = 0;
        ul.innerHTML = list
            .map(function (it, i) {
                var sel = i === commandSelectedIndex ? " cp-item-active" : "";
                return (
                    '<li class="cp-item' +
                    sel +
                    '" data-idx="' +
                    i +
                    '" role="option" aria-selected="' +
                    (i === commandSelectedIndex ? "true" : "false") +
                    '"><i class="fas ' +
                    it.icon +
                    '"></i><span>' +
                    escapeHtml(it.label) +
                    "</span></li>"
                );
            })
            .join("");
        if (!list.length) {
            ul.innerHTML =
                '<li class="cp-empty">Nenhum comando encontrado. Tente outras palavras.</li>';
        }
    }

    function executeCommandAt(index) {
        var inp = document.getElementById("commandInput");
        var list = filterCommands(inp ? inp.value : "");
        if (!list.length) return;
        var it = list[Math.min(index, list.length - 1)];
        if (it && typeof it.run === "function") {
            try {
                it.run();
            } catch (err) {}
        }
        closeCommandPalette();
    }

    function initCommandPalette() {
        var inp = document.getElementById("commandInput");
        var bg = document.getElementById("commandPaletteBackdrop");
        if (inp) {
            inp.addEventListener("input", function () {
                commandSelectedIndex = 0;
                renderCommandList(inp.value);
            });
            inp.addEventListener("keydown", function (e) {
                var list = filterCommands(inp.value);
                if (e.key === "ArrowDown") {
                    e.preventDefault();
                    commandSelectedIndex = (commandSelectedIndex + 1) % Math.max(1, list.length);
                    renderCommandList(inp.value);
                } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    commandSelectedIndex =
                        (commandSelectedIndex - 1 + list.length) % Math.max(1, list.length);
                    renderCommandList(inp.value);
                } else if (e.key === "Enter") {
                    e.preventDefault();
                    executeCommandAt(commandSelectedIndex);
                }
            });
        }
        if (bg) {
            bg.addEventListener("click", function (e) {
                if (e.target === bg) closeCommandPalette();
            });
        }
        var listEl = document.getElementById("commandList");
        if (listEl) {
            listEl.addEventListener("mousedown", function (e) {
                var li = e.target.closest(".cp-item");
                if (!li) return;
                e.preventDefault();
                var idx = parseInt(li.getAttribute("data-idx"), 10);
                if (!isNaN(idx)) {
                    commandSelectedIndex = idx;
                    executeCommandAt(idx);
                }
            });
        }
    }

    function updatePresenceStrip() {
        var host = document.getElementById("presenceAvatars");
        var cnt = document.getElementById("presenceCount");
        if (!host || !cnt) return;
        var initials = ["CM", "LP", "AR", "TS", "MV", "JF", "RK", "PN"];
        var n = clamp(state.activeAgents + randInt(-2, 3), 36, 58);
        cnt.textContent = String(n);
        var pick = [];
        for (var i = 0; i < 7; i++) {
            pick.push(initials[(i + randInt(0, 3)) % initials.length]);
        }
        host.innerHTML = pick
            .map(function (ini) {
                var hue = randInt(150, 280);
                return (
                    '<span class="av-dot" style="--av-h:' +
                    hue +
                    'deg" title="Simulação">' +
                    escapeHtml(ini) +
                    "</span>"
                );
            })
            .join("");
    }

    var insightRotateIndex = 0;

    function buildInsightLines() {
        var lines = [];
        var ansRate =
            state.recebidas > 0
                ? Math.round((state.atendidas / state.recebidas) * 1000) / 10
                : 0;
        if (state.fila > 8) {
            lines.push(
                "Fila acima do conforto — considere desviar agentes para o skill mais pressionado."
            );
        } else if (state.fila === 0) {
            lines.push(
                "Excelente: fila zerada. Janela ideal para treinos rápidos ou pausas escalonadas."
            );
        }
        if (state.nivel >= 97) {
            lines.push(
                "Nível de serviço elevado. Registre este período como benchmark para reporting."
            );
        }
        if (rt.latencyMs > 85) {
            lines.push(
                "Latência do canal subiu — correlacione com eventos CDC nos últimos 2 minutos."
            );
        }
        lines.push(
            "Taxa de atendimento em " +
                ansRate.toFixed(1).replace(".", ",") +
                "% — " +
                (ansRate >= 94
                    ? "dentro da zona verde."
                    : "monitore abandono nas próximas janelas.")
        );
        lines.push(
            "Throughput em " +
                String(rt.throughput) +
                " evt/s sugere ingestão " +
                (rt.throughput > 18 ? "acelerada" : "estável") +
                "."
        );
        lines.push(
            "Copiloto: priorize filas com maior TME nas barras inferiores para ganho rápido de CX."
        );
        return lines;
    }

    function rotateInsightTicker() {
        var el = document.getElementById("insightTickerText");
        if (!el) return;
        var lines = buildInsightLines();
        if (!lines.length) return;
        var idx = insightRotateIndex % lines.length;
        insightRotateIndex = (insightRotateIndex + 1) % lines.length;
        el.classList.remove("ticker-anim");
        void el.offsetWidth;
        el.textContent = lines[idx];
        el.classList.add("ticker-anim");
    }

    function updateForecastText() {
        var el = document.getElementById("forecastText");
        if (!el) return;
        var parts = [];
        if (state.fila > 10) {
            parts.push(
                "Pressão na fila tende a subir na próxima hora. Previsão: alta volatilidade em espera."
            );
        } else if (state.fila < 3) {
            parts.push(
                "Cenário estável: volume previsto moderado com baixa probabilidade de estouro de SLA de espera."
            );
        } else {
            parts.push(
                "Cenário misto: leve aumento de chamadas previsto; TME pode oscilar ±12%."
            );
        }
        if (state.nivel >= 96) {
            parts.push("NS consolidado — risco de degradação baixo na próxima janela.");
        } else {
            parts.push("NS mais sensível — recomenda-se reforço em picos conhecidos.");
        }
        el.textContent = parts.join(" ");
    }

    function maybeCelebrateNs() {
        if (state.nsCelebrate || state.nivel < 98) return;
        state.nsCelebrate = true;
        var card = document.querySelector('.kpi-card[data-drill="ns"]');
        if (card) {
            card.classList.add("kpi-celebrate");
            setTimeout(function () {
                card.classList.remove("kpi-celebrate");
            }, 3200);
        }
        showToast("Meta de excelência: NS acima de 98% no período.");
    }

    function initScrollReveal() {
        if (!("IntersectionObserver" in window)) {
            document.querySelectorAll(".reveal-section").forEach(function (el) {
                el.classList.add("is-visible");
            });
            return;
        }
        var io = new IntersectionObserver(
            function (entries) {
                entries.forEach(function (en) {
                    if (en.isIntersecting) {
                        en.target.classList.add("is-visible");
                        io.unobserve(en.target);
                    }
                });
            },
            { root: null, rootMargin: "0px 0px -6% 0px", threshold: 0.08 }
        );
        document.querySelectorAll(".reveal-section").forEach(function (el) {
            io.observe(el);
        });
    }

    function initKpiDeckTilt() {
        var deck = document.getElementById("kpiDeck");
        if (!deck) return;
        var raf = null;
        deck.addEventListener("mousemove", function (e) {
            if (document.body.classList.contains("reduce-fx")) return;
            if (raf) cancelAnimationFrame(raf);
            raf = requestAnimationFrame(function () {
                var card = e.target.closest(".kpi-card");
                deck.querySelectorAll(".kpi-card").forEach(function (c) {
                    c.style.transform = "";
                });
                if (!card) return;
                var r = card.getBoundingClientRect();
                var px = (e.clientX - r.left) / r.width - 0.5;
                var py = (e.clientY - r.top) / r.height - 0.5;
                card.style.transform =
                    "perspective(900px) rotateY(" +
                    (px * 10).toFixed(2) +
                    "deg) rotateX(" +
                    (-py * 8).toFixed(2) +
                    "deg) translateZ(4px)";
            });
        });
        deck.addEventListener("mouseleave", function () {
            deck.querySelectorAll(".kpi-card").forEach(function (c) {
                c.style.transform = "";
            });
        });
    }

    function closeSecondaryModals() {
        closeDrillModal();
        closeHelpModal();
        closeCommandPalette();
        closeExecutiveSnapshotModal();
        closeChamadoModal();
    }

    var CHAMADO_STATUS_LABEL = {
        enviando: "Enviando…",
        entregue: "Entregue",
        recebido: "Recebido",
        em_analise: "Em análise",
        em_atendimento: "Em atendimento",
        aguardando_cliente: "Aguardando retorno",
        respondido: "Respondido",
        resolvido: "Resolvido",
        cancelado: "Cancelado",
    };

    var CHAMADO_INCOMING_POOL = [
        {
            title: "Solicitação de reforço — fila DETRAN",
            body: "Volume 18% acima da média móvel. Avaliar desvio de headcount para as próximas 2h.",
            priority: "alta",
            queue: "DETRAN",
            from: "WFM / Escala",
        },
        {
            title: "Falha intermitente em gravação (skill Saúde)",
            body: "3 estações sem commit de gravação nos últimos 12 min. Ticket correlacionado ao tronco B.",
            priority: "critica",
            queue: "SAÚDE",
            from: "TI — Telefonia",
        },
        {
            title: "Retorno de monitoria — script de saudação",
            body: "Amostra #2847 reprovada por desvio de script. Revisar operadores do cluster A.",
            priority: "media",
            queue: "OUTROS",
            from: "Qualidade / Monitoria",
        },
        {
            title: "Bridge opcional — latência de ingestão",
            body: "p95 de ingestão acima do orçamento por 3 janelas. NOC sugere correlacionar com evento de rede.",
            priority: "alta",
            queue: "INST. FINANCEIRA",
            from: "NOC / Infraestrutura",
        },
        {
            title: "Atualização de política de pausa",
            body: "Nova política vigente a partir do próximo turno. Confirmar leitura na supervisão.",
            priority: "baixa",
            queue: "CPTM",
            from: "Supervisão N2",
        },
    ];

    function nextChamadoIdentity() {
        state.chamadoSeq += 1;
        var d = new Date();
        return {
            id: state.chamadoSeq,
            protocol:
                "NX-" +
                d.getFullYear() +
                pad2(d.getMonth() + 1) +
                pad2(d.getDate()) +
                "-" +
                state.chamadoSeq,
        };
    }

    function getChamadoOperatorName() {
        var g = document.getElementById("userGreeting");
        if (!g) return "Operador Nexus";
        var strong = g.querySelector("strong");
        if (strong && strong.textContent.trim()) return strong.textContent.trim();
        return "Operador Nexus";
    }

    function saveChamadosStore() {
        try {
            localStorage.setItem(
                CHAMADOS_KEY,
                JSON.stringify({
                    chamados: state.chamados,
                    chamadoSeq: state.chamadoSeq,
                    chamadosAutoRx: state.chamadosAutoRx,
                })
            );
        } catch (e) {}
    }

    function loadChamadosStore() {
        try {
            var raw = localStorage.getItem(CHAMADOS_KEY);
            if (!raw) return;
            var data = JSON.parse(raw);
            if (Array.isArray(data.chamados)) state.chamados = data.chamados;
            if (typeof data.chamadoSeq === "number") state.chamadoSeq = data.chamadoSeq;
            if (typeof data.chamadosAutoRx === "boolean") state.chamadosAutoRx = data.chamadosAutoRx;
        } catch (e) {}
    }

    function isChamadoOpenStatus(st) {
        return (
            st === "recebido" ||
            st === "em_analise" ||
            st === "em_atendimento" ||
            st === "aguardando_cliente" ||
            st === "entregue" ||
            st === "enviando"
        );
    }

    function chamadoPendingInboundCount() {
        return state.chamados.filter(function (c) {
            return c.direction === "in" && isChamadoOpenStatus(c.status);
        }).length;
    }

    function updateChamadosStats() {
        var ins = 0;
        var outs = 0;
        var pend = 0;
        var res = 0;
        state.chamados.forEach(function (c) {
            if (c.direction === "in") ins++;
            else outs++;
            if (c.direction === "in" && isChamadoOpenStatus(c.status)) pend++;
            if (c.status === "resolvido") res++;
        });
        function set(id, v) {
            var el = document.getElementById(id);
            if (el) el.textContent = String(v);
        }
        set("chStatIn", ins);
        set("chStatOut", outs);
        set("chStatPending", pend);
        set("chStatResolved", res);
        var bd = document.getElementById("chamadosBadge");
        var n = chamadoPendingInboundCount();
        if (bd) {
            bd.hidden = n === 0;
            bd.textContent = String(n);
        }
        var mbn = document.getElementById("mbnChamadosBadge");
        if (mbn) {
            mbn.hidden = n === 0;
            mbn.textContent = String(n);
        }
    }

    function findChamado(id) {
        var n = parseInt(id, 10);
        for (var i = 0; i < state.chamados.length; i++) {
            if (state.chamados[i].id === n) return state.chamados[i];
        }
        return null;
    }

    function patchChamado(id, patch) {
        var c = findChamado(id);
        if (!c) return null;
        Object.keys(patch).forEach(function (k) {
            c[k] = patch[k];
        });
        c.updatedAt = Date.now();
        saveChamadosStore();
        renderChamadoList();
        updateChamadosStats();
        return c;
    }

    function pushChamadoResponse(id, author, text) {
        var c = findChamado(id);
        if (!c || !text.trim()) return;
        if (!c.responses) c.responses = [];
        c.responses.push({
            at: Date.now(),
            author: author,
            text: text.trim(),
        });
        c.updatedAt = Date.now();
        saveChamadosStore();
    }

    function createChamadoOutgoing(opts) {
        var now = Date.now();
        var ident = nextChamadoIdentity();
        var ticket = {
            id: ident.id,
            protocol: ident.protocol,
            direction: "out",
            title: opts.title,
            body: opts.body,
            priority: opts.priority || "media",
            queue: opts.queue || QUEUE_LABELS[0],
            dest: opts.dest || "Supervisão N2",
            status: "enviando",
            from: getChamadoOperatorName(),
            to: opts.dest || "Supervisão N2",
            createdAt: now,
            updatedAt: now,
            responses: [],
        };
        state.chamados.unshift(ticket);
        saveChamadosStore();
        renderChamadoList();
        updateChamadosStats();
        pushTimelineEntry(
            "Chamado " + ticket.protocol + " enviado para " + ticket.to + ".",
            "info"
        );
        showToast("Enviando chamado " + ticket.protocol + "…");
        setTimeout(function () {
            patchChamado(ticket.id, { status: "entregue" });
            showToast("Chamado " + ticket.protocol + " entregue (sim.).");
            pushCdcChamadoEvent("CHAMADO_OUT", ticket.protocol + " · entregue");
        }, 1400 + randInt(0, 600));
        setTimeout(function () {
            patchChamado(ticket.id, { status: "em_analise" });
            pushTimelineEntry(
                ticket.protocol + " em análise por " + ticket.to + ".",
                "info"
            );
            if (Math.random() < 0.45) {
                simulateIncomingChamado({
                    title: "RE: " + ticket.title,
                    body:
                        "Recebemos seu chamado " +
                        ticket.protocol +
                        ". Equipe alocada para análise. Retorno estimado em até 30 min (sim.).",
                    priority: ticket.priority,
                    queue: ticket.queue,
                    from: ticket.to,
                    linkedProtocol: ticket.protocol,
                });
            }
        }, 3200 + randInt(0, 2200));
        return ticket;
    }

    function simulateIncomingChamado(override) {
        var pick =
            override ||
            CHAMADO_INCOMING_POOL[randInt(0, CHAMADO_INCOMING_POOL.length - 1)];
        var now = Date.now();
        var ident = nextChamadoIdentity();
        var ticket = {
            id: ident.id,
            protocol: ident.protocol,
            direction: "in",
            title: pick.title,
            body: pick.body,
            priority: pick.priority || "media",
            queue: pick.queue || QUEUE_LABELS[randInt(0, QUEUE_LABELS.length - 1)],
            dest: getChamadoOperatorName(),
            status: "recebido",
            from: pick.from || "Supervisão N2",
            to: getChamadoOperatorName(),
            createdAt: now,
            updatedAt: now,
            responses: [],
            linkedProtocol: pick.linkedProtocol || null,
        };
        state.chamados.unshift(ticket);
        saveChamadosStore();
        renderChamadoList();
        updateChamadosStats();
        addAlert("Chamado recebido: " + ticket.protocol + " — " + ticket.title, "warn");
        pushTimelineEntry(
            "Chamado recebido " + ticket.protocol + " de " + ticket.from + ".",
            pick.priority === "critica" ? "crit" : "warn"
        );
        pushCdcChamadoEvent("CHAMADO_IN", ticket.protocol + " · " + ticket.from);
        if (ticket.priority === "critica") playAlertSound("crit");
        else if (ticket.priority === "alta") playAlertSound("warn");
        showToast("Chamado recebido: " + ticket.protocol);
        setTimeout(function () {
            if (ticket.status === "recebido") {
                patchChamado(ticket.id, { status: "em_analise" });
            }
        }, 2500 + randInt(0, 1500));
        return ticket;
    }

    function pushCdcChamadoEvent(code, msg) {
        var ts = new Date().toLocaleTimeString("pt-BR", { hour12: false });
        activityLog.unshift({
            ts: ts,
            code: code,
            msg: msg,
            level: "info",
        });
        if (activityLog.length > 80) activityLog.length = 80;
        renderActivityFeed();
    }

    function chamadoPriorityClass(p) {
        return "ch-pri-" + String(p || "media").toLowerCase();
    }

    function formatChamadoTime(ts) {
        return new Date(ts).toLocaleString("pt-BR", { hour12: false });
    }

    function filterChamadosForView() {
        var tab = state.chamadosTab || "inbox";
        var stF = state.chamadosStatusFilter || "all";
        var q = (state.chamadosSearchFilter || "").trim().toLowerCase();
        return state.chamados.filter(function (c) {
            if (tab === "inbox" && c.direction !== "in") return false;
            if (tab === "outbox" && c.direction !== "out") return false;
            if (stF === "open") {
                if (!isChamadoOpenStatus(c.status)) return false;
            } else if (stF !== "all" && c.status !== stF) {
                return false;
            }
            if (q) {
                var blob = (
                    c.protocol +
                    " " +
                    c.title +
                    " " +
                    c.from +
                    " " +
                    c.body +
                    " " +
                    c.queue
                ).toLowerCase();
                if (blob.indexOf(q) === -1) return false;
            }
            return true;
        });
    }

    function renderChamadoList() {
        var ul = document.getElementById("chamadoList");
        var empty = document.getElementById("chamadoListEmpty");
        if (!ul) return;
        var rows = filterChamadosForView();
        if (!rows.length) {
            ul.innerHTML = "";
            if (empty) empty.hidden = false;
            return;
        }
        if (empty) empty.hidden = true;
        ul.innerHTML = rows
            .map(function (c) {
                var dir =
                    c.direction === "in"
                        ? '<span class="ch-dir ch-dir-in"><i class="fas fa-arrow-down"></i> Recebido</span>'
                        : '<span class="ch-dir ch-dir-out"><i class="fas fa-arrow-up"></i> Enviado</span>';
                var st = CHAMADO_STATUS_LABEL[c.status] || c.status;
                var actions = "";
                if (c.direction === "in" && isChamadoOpenStatus(c.status)) {
                    actions +=
                        '<button type="button" class="ch-act" data-ch-act="assume" data-id="' +
                        c.id +
                        '">Assumir</button>';
                    if (c.status === "em_atendimento" || c.status === "em_analise") {
                        actions +=
                            '<button type="button" class="ch-act" data-ch-act="reply" data-id="' +
                            c.id +
                            '">Responder</button>';
                    }
                    actions +=
                        '<button type="button" class="ch-act ch-act-ok" data-ch-act="resolve" data-id="' +
                        c.id +
                        '">Resolver</button>';
                }
                if (c.direction === "out" && (c.status === "enviando" || c.status === "entregue")) {
                    actions +=
                        '<button type="button" class="ch-act ch-act-warn" data-ch-act="cancel" data-id="' +
                        c.id +
                        '">Cancelar envio</button>';
                }
                actions +=
                    '<button type="button" class="ch-act" data-ch-act="view" data-id="' +
                    c.id +
                    '">Detalhes</button>';
                return (
                    '<li class="chamado-card ' +
                    chamadoPriorityClass(c.priority) +
                    (isChamadoOpenStatus(c.status) && c.direction === "in"
                        ? " chamado-card-open"
                        : "") +
                    '" data-id="' +
                    c.id +
                    '"><div class="ch-card-top">' +
                    dir +
                    '<span class="ch-protocol mono">' +
                    escapeHtml(c.protocol) +
                    '</span><span class="ch-status">' +
                    escapeHtml(st) +
                    '</span></div><h4 class="ch-card-title">' +
                    escapeHtml(c.title) +
                    '</h4><p class="ch-card-meta mono">' +
                    escapeHtml(c.queue) +
                    " · " +
                    escapeHtml(c.direction === "in" ? c.from : c.to) +
                    " · " +
                    escapeHtml(formatChamadoTime(c.updatedAt)) +
                    '</p><div class="ch-card-actions">' +
                    actions +
                    "</div></li>"
                );
            })
            .join("");
    }

    function buildChamadoModalHtml(c) {
        var st = CHAMADO_STATUS_LABEL[c.status] || c.status;
        var rows = [];
        function row(k, v) {
            rows.push(
                '<div class="drill-kv"><span class="k">' +
                    escapeHtml(k) +
                    '</span><span class="v">' +
                    escapeHtml(v) +
                    "</span></div>"
            );
        }
        row("Protocolo", c.protocol);
        row("Direção", c.direction === "in" ? "Recebido" : "Enviado");
        row("Status", st);
        row("Prioridade", c.priority);
        row("Fila", c.queue);
        row("De", c.from);
        row("Para", c.to);
        row("Aberto em", formatChamadoTime(c.createdAt));
        row("Atualizado", formatChamadoTime(c.updatedAt));
        if (c.linkedProtocol) row("Vinculado a", c.linkedProtocol);
        var html =
            rows.join("") +
            '<div class="ch-modal-body-block"><span class="ch-modal-lbl">Descrição</span><p>' +
            escapeHtml(c.body) +
            "</p></div>";
        if (c.responses && c.responses.length) {
            html +=
                '<div class="ch-modal-body-block"><span class="ch-modal-lbl">Histórico</span><ul class="ch-modal-thread">';
            c.responses.forEach(function (r) {
                html +=
                    "<li><span class=\"mono\">" +
                    escapeHtml(formatChamadoTime(r.at)) +
                    " · " +
                    escapeHtml(r.author) +
                    "</span><p>" +
                    escapeHtml(r.text) +
                    "</p></li>";
            });
            html += "</ul></div>";
        }
        if (c.direction === "in" && isChamadoOpenStatus(c.status)) {
            html +=
                '<label for="chModalReply" class="ch-modal-lbl">Resposta</label><textarea id="chModalReply" class="ch-modal-reply" rows="3" maxlength="2000" placeholder="Digite sua resposta ao chamado…"></textarea>';
        }
        return html;
    }

    function openChamadoModal(id, mode) {
        var c = findChamado(id);
        if (!c) return;
        state.chamadoActiveId = c.id;
        var m = document.getElementById("chamadoModal");
        var t = document.getElementById("chamadoModalTitle");
        var b = document.getElementById("chamadoModalBody");
        var primary = document.getElementById("chamadoModalPrimary");
        if (t) t.textContent = c.protocol + " — " + c.title;
        if (b) b.innerHTML = buildChamadoModalHtml(c);
        if (primary) {
            if (mode === "reply" && c.direction === "in") {
                primary.hidden = false;
                primary.textContent = "Enviar resposta";
                primary.setAttribute("data-ch-modal-act", "reply");
            } else if (c.direction === "in" && c.status === "recebido") {
                primary.hidden = false;
                primary.textContent = "Assumir chamado";
                primary.setAttribute("data-ch-modal-act", "assume");
            } else {
                primary.hidden = true;
                primary.removeAttribute("data-ch-modal-act");
            }
        }
        if (m) m.classList.add("active");
    }

    function closeChamadoModal() {
        var m = document.getElementById("chamadoModal");
        if (m) m.classList.remove("active");
        state.chamadoActiveId = null;
    }

    function handleChamadoModalPrimary() {
        var btn = document.getElementById("chamadoModalPrimary");
        var act = btn && btn.getAttribute("data-ch-modal-act");
        var id = state.chamadoActiveId;
        if (!id) return;
        if (act === "assume") {
            patchChamado(id, { status: "em_atendimento" });
            pushTimelineEntry("Chamado assumido localmente.", "info");
            showToast("Chamado em atendimento.");
            openChamadoModal(id);
            return;
        }
        if (act === "reply") {
            var ta = document.getElementById("chModalReply");
            var txt = ta ? ta.value.trim() : "";
            if (!txt) {
                showToast("Digite uma resposta.");
                return;
            }
            pushChamadoResponse(id, getChamadoOperatorName(), txt);
            patchChamado(id, { status: "respondido" });
            pushTimelineEntry("Resposta registrada no chamado.", "info");
            showToast("Resposta enviada (sim.).");
            closeChamadoModal();
            renderChamadoList();
        }
    }

    function handleChamadoListAction(act, id) {
        if (act === "view") {
            openChamadoModal(id);
            return;
        }
        if (act === "assume") {
            patchChamado(id, { status: "em_atendimento" });
            showToast("Chamado assumido.");
            return;
        }
        if (act === "reply") {
            openChamadoModal(id, "reply");
            return;
        }
        if (act === "resolve") {
            patchChamado(id, { status: "resolvido" });
            pushTimelineEntry("Chamado marcado como resolvido.", "info");
            showToast("Chamado resolvido.");
            return;
        }
        if (act === "cancel") {
            patchChamado(id, { status: "cancelado" });
            showToast("Envio cancelado.");
        }
    }

    function exportChamadosJson() {
        var blob = new Blob(
            [
                JSON.stringify(
                    {
                        exportedAt: new Date().toISOString(),
                        chamados: state.chamados,
                    },
                    null,
                    2
                ),
            ],
            { type: "application/json;charset=utf-8;" }
        );
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "nexus_chamados_" + Date.now() + ".json";
        a.click();
        URL.revokeObjectURL(a.href);
        showToast("Chamados exportados (JSON).");
    }

    function scheduleChamadosAutoRx() {
        if (state.chamadoSimTimer) {
            clearInterval(state.chamadoSimTimer);
            state.chamadoSimTimer = null;
        }
        if (!state.chamadosAutoRx) return;
        state.chamadoSimTimer = setInterval(function () {
            if (Math.random() < 0.55) simulateIncomingChamado();
        }, 14000);
    }

    function seedChamadosIfEmpty() {
        if (state.chamados.length) return;
        var seeds = [
            {
                direction: "in",
                title: "Boas-vindas — central de chamados",
                body: "Este é um chamado de demonstração. Use Assumir, Responder ou Resolver para simular o fluxo.",
                priority: "baixa",
                queue: "OUTROS",
                from: "Supervisão N2",
                status: "recebido",
            },
        ];
        seeds.forEach(function (s) {
            var now = Date.now() - randInt(60000, 240000);
            var ident = nextChamadoIdentity();
            state.chamados.push({
                id: ident.id,
                protocol: ident.protocol,
                direction: s.direction,
                title: s.title,
                body: s.body,
                priority: s.priority,
                queue: s.queue,
                dest: getChamadoOperatorName(),
                status: s.status,
                from: s.from,
                to: getChamadoOperatorName(),
                createdAt: now,
                updatedAt: now,
                responses: [],
            });
        });
        saveChamadosStore();
    }

    function initChamadosSystem() {
        loadChamadosStore();
        seedChamadosIfEmpty();
        var qSel = document.getElementById("chQueue");
        if (qSel) {
            qSel.innerHTML = QUEUE_LABELS.map(function (l) {
                return (
                    '<option value="' + escapeHtml(l) + '">' + escapeHtml(l) + "</option>"
                );
            }).join("");
        }
        var auto = document.getElementById("chAutoReceive");
        if (auto) auto.checked = !!state.chamadosAutoRx;
        renderChamadoList();
        updateChamadosStats();
        scheduleChamadosAutoRx();

        var form = document.getElementById("chamadoForm");
        if (form) {
            form.addEventListener("submit", function (e) {
                e.preventDefault();
                var title = document.getElementById("chTitle").value.trim();
                var body = document.getElementById("chBody").value.trim();
                var queue = document.getElementById("chQueue").value;
                var priority = document.getElementById("chPriority").value;
                var dest = document.getElementById("chDest").value;
                if (!title || !body) {
                    showToast("Preencha assunto e descrição.");
                    return;
                }
                createChamadoOutgoing({
                    title: title,
                    body: body,
                    queue: queue,
                    priority: priority,
                    dest: dest,
                });
                form.reset();
                var pri = document.getElementById("chPriority");
                if (pri) pri.value = "media";
            });
        }
        var btnClear = document.getElementById("btnChamadoClearForm");
        if (btnClear) {
            btnClear.addEventListener("click", function () {
                var f = document.getElementById("chamadoForm");
                if (f) f.reset();
            });
        }
        var btnSim = document.getElementById("btnSimIncomingChamado");
        if (btnSim) btnSim.addEventListener("click", function () {
            simulateIncomingChamado();
        });
        var btnExp = document.getElementById("btnExportChamados");
        if (btnExp) btnExp.addEventListener("click", exportChamadosJson);
        if (auto) {
            auto.addEventListener("change", function () {
                state.chamadosAutoRx = this.checked;
                saveChamadosStore();
                scheduleChamadosAutoRx();
                showToast(
                    state.chamadosAutoRx
                        ? "Recepção automática ativada."
                        : "Recepção automática desativada."
                );
            });
        }
        document.querySelectorAll("[data-ch-tab]").forEach(function (btn) {
            btn.addEventListener("click", function () {
                state.chamadosTab = btn.getAttribute("data-ch-tab") || "inbox";
                document.querySelectorAll("[data-ch-tab]").forEach(function (b) {
                    var on = b === btn;
                    b.classList.toggle("ch-tab-active", on);
                    b.setAttribute("aria-selected", on ? "true" : "false");
                });
                renderChamadoList();
            });
        });
        var stFilter = document.getElementById("chFilterStatus");
        if (stFilter) {
            stFilter.addEventListener("change", function () {
                state.chamadosStatusFilter = this.value;
                renderChamadoList();
            });
        }
        var chSearch = document.getElementById("chSearchFilter");
        if (chSearch) {
            chSearch.addEventListener("input", function () {
                state.chamadosSearchFilter = this.value;
                renderChamadoList();
            });
        }
        var list = document.getElementById("chamadoList");
        if (list) {
            list.addEventListener("click", function (e) {
                var b = e.target.closest("[data-ch-act]");
                if (!b) return;
                handleChamadoListAction(
                    b.getAttribute("data-ch-act"),
                    b.getAttribute("data-id")
                );
            });
        }
        var hdr = document.getElementById("btnHeaderChamados");
        if (hdr) {
            hdr.addEventListener("click", function () {
                NexusDash.scrollToId("sectionChamados");
            });
        }
        var mClose = document.getElementById("chamadoModalClose");
        if (mClose) mClose.addEventListener("click", closeChamadoModal);
        var mPri = document.getElementById("chamadoModalPrimary");
        if (mPri) mPri.addEventListener("click", handleChamadoModalPrimary);
        var mOverlay = document.getElementById("chamadoModal");
        if (mOverlay) {
            mOverlay.addEventListener("click", function (e) {
                if (e.target.id === "chamadoModal") closeChamadoModal();
            });
        }
    }

    function buildKpiDrillHtml(key) {
        var rows = [];
        function row(k, v) {
            rows.push(
                '<div class="drill-kv"><span class="k">' +
                    escapeHtml(k) +
                    '</span><span class="v">' +
                    escapeHtml(v) +
                    "</span></div>"
            );
        }
        if (key === "recebidas") {
            row("Volume atual", String(state.recebidas));
            row("Pico estimado (hora)", String(randInt(55, 95)));
            row("Canal predominante", rt.channel);
            row("Observação", "Simulação — não usar para SLA contratual.");
        } else if (key === "atendidas") {
            row("Atendidas", String(state.atendidas));
            row("1ª resolução (est.)", String(randInt(82, 94)) + "%");
            row("Transferências (est.)", String(randInt(2, 9)) + "%");
        } else if (key === "fila") {
            row("Em fila", String(state.fila));
            row("SLA espera alvo", "< 120s (sim.)");
            row("Maior fila", QUEUE_LABELS[randInt(0, QUEUE_LABELS.length - 1)]);
        } else if (key === "atendimento") {
            row("Em atendimento", String(state.emAtend));
            row("Ocupação ACD (est.)", String(randInt(68, 91)) + "%");
        } else if (key === "abandonadas") {
            row("Abandonadas", String(state.abandon));
            row("Taxa sobre recebidas", pctPart(state.abandon, state.recebidas));
        } else if (key === "desistentes") {
            row("Desistentes", String(state.desist));
            row("Taxa sobre recebidas", pctPart(state.desist, state.recebidas));
        } else if (key === "tma") {
            row("TMA atual", formatHMS(state.tmaSec));
            row("Meta interna (sim.)", "00:05:30");
        } else if (key === "tme") {
            row("TME atual", formatHMS(state.tmeSec));
            row("Meta interna (sim.)", "00:00:45");
        } else if (key === "ns") {
            row("Nível de serviço", state.nivel + "%");
            row("Meta", "95%");
        } else {
            row("Indicador", key);
            row("Valor", "—");
        }
        return rows.join("");
    }

    function openKpiDrill(key) {
        var titles = {
            recebidas: "Recebidas — detalhe",
            atendidas: "Atendidas — detalhe",
            fila: "Fila de espera — detalhe",
            atendimento: "Em atendimento — detalhe",
            abandonadas: "Abandonadas — detalhe",
            desistentes: "Desistentes — detalhe",
            tma: "TMA — detalhe",
            tme: "TME — detalhe",
            ns: "Nível de serviço — detalhe",
        };
        openDrillModal(titles[key] || "Indicador", buildKpiDrillHtml(key));
    }

    function exportDashboardJson() {
        var snap = {
            exportedAt: new Date().toISOString(),
            period: state.periodView,
            state: state,
            rt: rt,
            cdcEvents: activityLog.slice(0, 40),
        };
        var blob = new Blob([JSON.stringify(snap, null, 2)], {
            type: "application/json;charset=utf-8;",
        });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "nexus_snapshot_" + Date.now() + ".json";
        a.click();
        URL.revokeObjectURL(a.href);
        showToast("Instantâneo JSON exportado.");
    }

    function exportCdcJson() {
        var blob = new Blob([JSON.stringify(activityLog, null, 2)], {
            type: "application/json;charset=utf-8;",
        });
        var a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = "nexus_cdc_feed_" + Date.now() + ".json";
        a.click();
        URL.revokeObjectURL(a.href);
        showToast("Feed CDC exportado.");
    }

    function initSparkBuffers() {
        ["sparkRecv", "sparkAns", "sparkFila", "sparkLive"].forEach(function (k) {
            if (!state[k].length) {
                state[k] = [];
                for (var i = 0; i < 14; i++) {
                    state[k].push(0.28 + Math.random() * 0.45);
                }
            }
        });
    }

    function pushSpark(key, raw, min, max) {
        var span = Math.max(1, max - min);
        var n = clamp((raw - min) / span, 0, 1);
        state[key].push(n);
        if (state[key].length > 16) state[key].shift();
    }

    function renderSparkBars(hostId, arr) {
        var el = document.getElementById(hostId);
        if (!el || !arr.length) return;
        var slice = arr.slice(-14);
        var mx = Math.max.apply(null, slice);
        if (mx < 0.01) mx = 1;
        el.innerHTML = slice
            .map(function (v) {
                var h = Math.round((v / mx) * 100);
                return (
                    '<span class="hbar" style="height:' + Math.max(10, h) + '%"></span>'
                );
            })
            .join("");
    }

    function recordKpiSparks() {
        pushSpark("sparkRecv", state.recebidas, 380, 820);
        pushSpark("sparkAns", state.atendidas, 360, 800);
        pushSpark("sparkFila", state.fila, 0, 40);
        pushSpark("sparkLive", state.emAtend, 3, 45);
        renderSparkBars("sparkRecv", state.sparkRecv);
        renderSparkBars("sparkAns", state.sparkAns);
        renderSparkBars("sparkFila", state.sparkFila);
        renderSparkBars("sparkLive", state.sparkLive);
    }

    function animateIntegerTo(el, target, durMs) {
        if (!el) return;
        if (document.body.classList.contains("reduce-fx")) {
            el.textContent = String(target);
            return;
        }
        var raw = String(el.textContent || "0").replace(/\D/g, "");
        var start = parseInt(raw, 10);
        if (isNaN(start)) start = target;
        if (start === target) {
            el.textContent = String(target);
            return;
        }
        var t0 = performance.now();
        var id = el.id || "kpiAnim";
        if (!animateIntegerTo._r) animateIntegerTo._r = {};
        if (animateIntegerTo._r[id]) cancelAnimationFrame(animateIntegerTo._r[id]);
        function ease(p) {
            return 0.5 - Math.cos(Math.PI * p) / 2;
        }
        function frame(now) {
            var p = Math.min(1, (now - t0) / (durMs || 420));
            var val = Math.round(start + (target - start) * ease(p));
            el.textContent = String(val);
            if (p < 1) {
                animateIntegerTo._r[id] = requestAnimationFrame(frame);
            } else {
                animateIntegerTo._r[id] = null;
            }
        }
        animateIntegerTo._r[id] = requestAnimationFrame(frame);
    }

    function setKpiAnimatedInt(id, val) {
        animateIntegerTo(document.getElementById(id), val, 380);
    }

    function updateRibbonContextLine() {
        var el = document.getElementById("ribbonContextLine");
        if (!el) return;
        var scen = state.operationalScenario || "normal";
        var vy = state.vsYesterdayPct;
        var vyTxt = (vy >= 0 ? "+" : "") + vy.toFixed(1).replace(".", ",") + "%";
        el.textContent =
            (scen === "normal"
                ? "Correlações estáveis · volume "
                : scen === "peak"
                ? "Pico: elasticidade reduzida · volume "
                : "Incidente: priorize canal e abandono · volume ") +
            vyTxt +
            " vs ontem · NS " +
            state.nivel +
            "% · fila " +
            state.fila +
            ".";
        var pill = document.getElementById("ribbonPulseHint");
        if (pill) {
            pill.textContent =
                scen === "normal"
                    ? "Simulação estável"
                    : scen === "peak"
                    ? "Pressão elevada"
                    : "Degradação ativa";
        }
    }

    function updateScenarioBadgeDom() {
        var b = document.getElementById("scenarioBadge");
        if (!b) return;
        var scen = state.operationalScenario || "normal";
        b.textContent =
            scen === "normal"
                ? "Cenário: normal"
                : scen === "peak"
                ? "Cenário: pico"
                : "Cenário: incidente";
        var sel = document.getElementById("scenarioMode");
        if (sel) sel.value = scen;
    }

    function updateOkrStrip() {
        var dt = document.getElementById("okrAsOf");
        if (dt) dt.textContent = new Date().toLocaleTimeString("pt-BR", { hour12: false });
        var phase = Date.now() / 12000;
        var csat = clamp(
            78 + state.nivel * 0.18 + Math.sin(phase) * 0.55 + state.fila * 0.04,
            82,
            97
        );
        var fcr = clamp(79 + state.ansUnder30 * 0.09 + Math.cos(phase * 0.9) * 0.35, 80, 96);
        var wfm = clamp(
            82 + (state.activeAgents - 42) * 0.45 + Math.sin(phase * 1.3 + 1) * 1.1,
            74,
            99
        );
        var t1 = document.getElementById("okrVal1");
        var t2 = document.getElementById("okrVal2");
        var t3 = document.getElementById("okrVal3");
        if (t1) t1.textContent = csat.toFixed(1).replace(".", ",") + "% · meta 90%";
        if (t2) t2.textContent = fcr.toFixed(1).replace(".", ",") + "% · meta 85%";
        if (t3) t3.textContent = wfm.toFixed(1).replace(".", ",") + "% · meta 88%";
        var b1 = document.getElementById("okrBar1");
        var b2 = document.getElementById("okrBar2");
        var b3 = document.getElementById("okrBar3");
        if (b1) b1.style.width = Math.min(100, (csat / 90) * 100) + "%";
        if (b2) b2.style.width = Math.min(100, (fcr / 85) * 100) + "%";
        if (b3) b3.style.width = Math.min(100, (wfm / 88) * 100) + "%";
    }

    function getHandoffDoneMap() {
        try {
            var raw = localStorage.getItem(HANDOFF_KEY);
            if (!raw) return {};
            var arr = JSON.parse(raw);
            if (!Array.isArray(arr)) return {};
            return arr.reduce(function (acc, id) {
                acc[id] = true;
                return acc;
            }, {});
        } catch (e) {
            return {};
        }
    }

    function saveHandoffDoneMap(map) {
        var keys = Object.keys(map).filter(function (k) {
            return map[k];
        });
        try {
            localStorage.setItem(HANDOFF_KEY, JSON.stringify(keys));
        } catch (e) {}
    }

    function renderHandoffList() {
        var ul = document.getElementById("handoffList");
        if (!ul) return;
        var done = getHandoffDoneMap();
        ul.innerHTML = HANDOFF_ITEMS.map(function (it) {
            var chk = done[it.id] ? " checked" : "";
            return (
                '<li class="handoff-item"><label><input type="checkbox" data-hid="' +
                escapeHtml(it.id) +
                '"' +
                chk +
                " /> " +
                escapeHtml(it.label) +
                "</label></li>"
            );
        }).join("");
    }

    function initHandoffPanel() {
        renderHandoffList();
        var ul = document.getElementById("handoffList");
        if (ul) {
            ul.addEventListener("change", function (e) {
                var inp = e.target;
                if (!inp || inp.tagName !== "INPUT") return;
                var id = inp.getAttribute("data-hid");
                if (!id) return;
                var m = getHandoffDoneMap();
                m[id] = inp.checked;
                saveHandoffDoneMap(m);
            });
        }
        var togg = document.getElementById("btnToggleHandoff");
        var body = document.getElementById("handoffBody");
        if (togg && body) {
            togg.addEventListener("click", function () {
                var willOpen = body.hidden;
                body.hidden = !willOpen;
                togg.setAttribute("aria-expanded", willOpen ? "true" : "false");
                togg.classList.toggle("handoff-open", willOpen);
            });
        }
        var reset = document.getElementById("btnResetHandoff");
        if (reset) {
            reset.addEventListener("click", function () {
                try {
                    localStorage.removeItem(HANDOFF_KEY);
                } catch (e) {}
                renderHandoffList();
                showToast("Checklist reiniciada.");
            });
        }
    }

    function initScenarioMode() {
        var sel = document.getElementById("scenarioMode");
        if (!sel) return;
        sel.value = state.operationalScenario || "normal";
        sel.addEventListener("change", function () {
            var v = this.value;
            if (v !== "normal" && v !== "peak" && v !== "incident") v = "normal";
            state.operationalScenario = v;
            saveDashPrefs();
            updateScenarioBadgeDom();
            updateRibbonContextLine();
            pushTimelineEntry(
                v === "normal"
                    ? "Cenário dinâmico: modo normal."
                    : v === "peak"
                    ? "Cenário dinâmico: pico de demanda."
                    : "Cenário dinâmico: incidente / degradação.",
                "info"
            );
            showToast(
                v === "normal"
                    ? "Cenário: normal."
                    : v === "peak"
                    ? "Cenário: pico."
                    : "Cenário: incidente."
            );
        });
    }

    function pctPart(n, total) {
        if (!total) return "(0%)";
        return "(" + Math.round((n / total) * 100) + "%)";
    }

    function applyKpiDom() {
        var prev = state.kpiPrev;
        function set(id, txt) {
            var el = document.getElementById(id);
            if (el) el.textContent = txt;
        }
        setKpiAnimatedInt("kpiRecebidas", state.recebidas);
        setKpiAnimatedInt("kpiAtendidas", state.atendidas);
        setKpiAnimatedInt("kpiFila", state.fila);
        setKpiAnimatedInt("kpiAtendimento", state.emAtend);
        setKpiAnimatedInt("kpiAbandon", state.abandon);
        setKpiAnimatedInt("kpiDesist", state.desist);
        set("kpiAbandonPct", pctPart(state.abandon, state.recebidas));
        set("kpiDesistPct", pctPart(state.desist, state.recebidas));
        set("kpiTma", formatHMS(state.tmaSec));
        set("kpiTme", formatHMS(state.tmeSec));
        set("kpiNivel", state.nivel + "%");
        setKpiAnimatedInt("ligHojeRecv", state.ligRecv);
        setKpiAnimatedInt("ligHojeAns", state.ligAns);
        setKpiAnimatedInt("ligHojeDes", state.ligDes);
        setKpiAnimatedInt("ligHojeAbn", state.ligAbn);
        setKpiAnimatedInt("donutAnsTotal", state.ansTotal);
        setKpiAnimatedInt("donutAbTotal", state.abTotal);
        var gp = document.getElementById("gaugePctText");
        if (gp) gp.textContent = String(state.aproveit).replace(".", ",") + "%";
        if (prev) {
            updateKpiDeltas(prev);
            updateKpiInsightTitles(prev);
        } else {
            clearKpiDeltas();
        }
        updateSlaWidgets();
        updateQueueRankList();
        updateExecutiveStrip();
        updateForecastText();
        maybeCelebrateNs();
        updateInsightsBenchmarkLine();
        updateReliabilityStrip();
        initSparkBuffers();
        recordKpiSparks();
        updateRibbonContextLine();
        updateScenarioBadgeDom();
        updateOkrStrip();
        updateAuxTurnPanel();
        updateTopOperatorsPanel();
        state.kpiPrev = {
            recebidas: state.recebidas,
            atendidas: state.atendidas,
            fila: state.fila,
            emAtend: state.emAtend,
            abandon: state.abandon,
            desist: state.desist,
            tmaSec: state.tmaSec,
            tmeSec: state.tmeSec,
            nivel: state.nivel,
        };
    }

    function syncChartsFromState(animate) {
        function u(chart) {
            if (!chart) return;
            if (animate) chart.update();
            else chart.update("none");
        }
        if (charts.status) {
            charts.status.data.datasets[0].data = state.status.slice();
            u(charts.status);
        }
        if (charts.tmaDept) {
            charts.tmaDept.data.datasets[0].data = state.tmaDept.slice();
            u(charts.tmaDept);
        }
        if (charts.donutAns) {
            charts.donutAns.data.datasets[0].data = [
                state.ansUnder30,
                Math.max(0.1, 100 - state.ansUnder30),
            ];
            u(charts.donutAns);
        }
        if (charts.donutAb) {
            charts.donutAb.data.datasets[0].data = [
                state.abUnder30,
                Math.max(0.1, 100 - state.abUnder30),
            ];
            u(charts.donutAb);
        }
        if (charts.tmaQueue) {
            charts.tmaQueue.data.datasets[0].data = state.tmaQueue.slice();
            u(charts.tmaQueue);
        }
        if (charts.tmeQueue) {
            charts.tmeQueue.data.datasets[0].data = state.tmeQueue.slice();
            u(charts.tmeQueue);
        }
        if (charts.gauge) {
            charts.gauge.data.datasets[0].data = [
                state.aproveit,
                100 - state.aproveit,
            ];
            u(charts.gauge);
        }
        if (charts.hourly) {
            charts.hourly.data.datasets[0].data = state.hourlyRecv.slice();
            u(charts.hourly);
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
        if (Math.random() < 0.5) {
            pushTimelineEntry(
                "Sincronização manual: métricas e gráficos reprocessados.",
                "info"
            );
        }
        state.occEstPct = clamp(
            Math.round((state.occEstPct + (Math.random() - 0.5) * 2.2) * 10) / 10,
            68,
            94
        );
        state.pendingCallbacks = clamp(state.pendingCallbacks + randInt(-2, 2), 0, 48);
        state.qaSampleSize = clamp(state.qaSampleSize + randInt(-2, 2), 18, 55);
        state.emailBacklogSim = clamp(state.emailBacklogSim + randInt(-4, 4), 40, 220);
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
        if (level === "crit" || level === "critical") playAlertSound("crit");
        else if (level === "warn" || level === "warning") playAlertSound("warn");
    }

    var PRIORITY_ALERT_SIM = [
        {
            level: "warn",
            text: "Filas governamentais acima do conforto operacional — reavaliar headcount.",
        },
        { level: "info", text: "Replay de lote CDC concluído sem divergências." },
        {
            level: "crit",
            text: "Simulação: degradação em rota SIP secundária — failover automático exercitado.",
        },
        { level: "warn", text: "WFM: aderência abaixo da meta nas duas últimas janelas." },
        { level: "ok", text: "Checklist de cabine: 100% das estações em conformidade." },
        {
            level: "info",
            text: "Publicação de script de abordagem v3.2 disponível no cluster A.",
        },
    ];

    function alertSeverityRank(level) {
        var lv = String(level || "").toLowerCase();
        if (lv === "crit" || lv === "critical") return 0;
        if (lv === "warn" || lv === "warning") return 1;
        if (lv === "info") return 2;
        if (lv === "ok" || lv === "success") return 3;
        return 4;
    }

    function markAlertReadById(id) {
        var n = parseInt(id, 10);
        if (isNaN(n)) return;
        state.alerts.forEach(function (a) {
            if (a.id === n) a.read = true;
        });
        renderAlerts();
        showToast("Alerta marcado como lido.");
    }

    function renderPriorityAlertsPanel() {
        var ul = document.getElementById("priorityAlertList");
        var bd = document.getElementById("priorityAlertBadge");
        if (!ul) return;
        var sorted = state.alerts.slice().sort(function (a, b) {
            var ra = alertSeverityRank(a.level);
            var rb = alertSeverityRank(b.level);
            if (ra !== rb) return ra - rb;
            if (a.read !== b.read) return (a.read ? 1 : 0) - (b.read ? 1 : 0);
            return b.t - a.t;
        });
        var pick = sorted.slice(0, 6);
        if (!pick.length) {
            ul.innerHTML =
                '<li class="pa-empty">Nenhum alerta na fila. Use “Gerar alertas” para simulação.</li>';
        } else {
            ul.innerHTML = pick
                .map(function (a) {
                    var sev = String(a.level || "info").toLowerCase();
                    var rcls = a.read ? " pa-read" : "";
                    var time = new Date(a.t).toLocaleTimeString("pt-BR", { hour12: false });
                    return (
                        '<li class="pa-item pa-' +
                        escapeHtml(sev) +
                        rcls +
                        '"><div class="pa-main"><span class="pa-level">' +
                        escapeHtml(sev) +
                        '</span><span class="pa-msg">' +
                        escapeHtml(a.text) +
                        '</span><span class="pa-time mono">' +
                        escapeHtml(time) +
                        '</span></div><button type="button" class="pa-read-btn" data-aid="' +
                        a.id +
                        '" aria-label="Marcar como lido">Lido</button></li>'
                    );
                })
                .join("");
        }
        if (bd) bd.textContent = String(unreadCount());
    }

    function simulateBatchAlerts() {
        var n = randInt(2, 4);
        for (var i = 0; i < n; i++) {
            var it = PRIORITY_ALERT_SIM[randInt(0, PRIORITY_ALERT_SIM.length - 1)];
            state.alerts.unshift({
                id: alertIdSeq++,
                t: Date.now(),
                text: it.text,
                level: it.level,
                read: false,
            });
            if (state.alerts.length > 40) state.alerts.pop();
        }
        renderAlerts();
        showToast(n + " alertas simulados adicionados.");
    }

    function updateAuxTurnPanel() {
        var o = document.getElementById("auxOccPct");
        var c = document.getElementById("auxCallbacks");
        var q = document.getElementById("auxQaN");
        var e = document.getElementById("auxEmailBacklog");
        if (o) o.textContent = state.occEstPct.toFixed(1).replace(".", ",") + "%";
        if (c) c.textContent = String(state.pendingCallbacks);
        if (q) q.textContent = String(state.qaSampleSize);
        if (e) e.textContent = String(state.emailBacklogSim);
    }

    function updateTopOperatorsPanel() {
        var host = document.getElementById("topOpsList");
        if (!host || !state.operators.length) return;
        var rows = state.operators
            .slice()
            .sort(function (a, b) {
                return b.ans - a.ans;
            })
            .slice(0, 3);
        host.innerHTML = rows
            .map(function (op, idx) {
                var med = idx === 0 ? "1º" : idx === 1 ? "2º" : "3º";
                var pct = op.recv ? Math.round((op.ans / op.recv) * 1000) / 10 : 0;
                return (
                    '<li class="top-op-item"><span class="top-op-rank mono">' +
                    med +
                    '</span><span class="top-op-name">' +
                    escapeHtml(op.name) +
                    '</span><span class="top-op-meta mono">' +
                    op.ans +
                    " atd · " +
                    pct +
                    "% ef.</span></li>"
                );
            })
            .join("");
    }

    function copyTimelineToClipboard() {
        var lines = (state.timelineEvents || []).map(function (ev) {
            var ts = new Date(ev.t).toLocaleString("pt-BR");
            return ts + " [" + (ev.sev || "info") + "] " + (ev.msg || "");
        });
        var text = lines.length ? lines.join("\n") : "(timeline vazia)";
        copyTextToClipboard(
            text,
            function () {
                showToast("Timeline copiada para a área de transferência.");
            },
            function () {
                showToast("Não foi possível copiar a timeline.");
            }
        );
    }

    function initInsightsExtraPanel() {
        var list = document.getElementById("priorityAlertList");
        if (list) {
            list.addEventListener("click", function (e) {
                var btn = e.target.closest(".pa-read-btn");
                if (!btn) return;
                var id = btn.getAttribute("data-aid");
                if (id == null) return;
                markAlertReadById(id);
            });
        }
        var bSim = document.getElementById("btnSimulateAlerts");
        if (bSim) bSim.addEventListener("click", simulateBatchAlerts);
        var bOpen = document.getElementById("btnOpenAlertsDrawer");
        if (bOpen) {
            bOpen.addEventListener("click", function () {
                NexusDash.toggleAlertsDrawer();
            });
        }
        var grid = document.getElementById("quickActionsGrid");
        if (grid) {
            grid.addEventListener("click", function (e) {
                var b = e.target.closest("[data-qa]");
                if (!b) return;
                var q = b.getAttribute("data-qa");
                if (q === "drill-fila") openKpiDrill("fila");
                else if (q === "drill-ns") openKpiDrill("ns");
                else if (q === "copy-summary") copyKpiSummaryToClipboard();
                else if (q === "snapshot") openExecutiveSnapshotModal();
                else if (q === "scroll-cdc") NexusDash.scrollToId("sectionCdcFeed");
                else if (q === "scroll-obs") NexusDash.scrollToId("sectionObsPulse");
                else if (q === "scroll-handoff") {
                    NexusDash.scrollToId("sectionHandoff");
                    var hb = document.getElementById("handoffBody");
                    var tg = document.getElementById("btnToggleHandoff");
                    if (hb && hb.hidden && tg) tg.click();
                } else if (q === "copy-timeline") copyTimelineToClipboard();
                else if (q === "scroll-chamados") NexusDash.scrollToId("sectionChamados");
            });
        }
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
                var cls = a.read ? "" : "unread";
                return (
                    "<li class='" +
                    cls +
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
        renderPriorityAlertsPanel();
    }

    function setLastSync() {
        var el = document.getElementById("lastSyncTime");
        state.lastSyncMs = Date.now();
        if (el) {
            el.textContent = new Date().toLocaleString("pt-BR");
        }
        updateLastSyncRelative();
    }

    function clockTick() {
        var el = document.getElementById("clockDisplay");
        if (el) {
            el.textContent = new Date().toLocaleTimeString("pt-BR", {
                hour12: false,
            });
        }
        var utc = document.getElementById("clockUtc");
        if (utc) {
            utc.textContent = new Date().toLocaleTimeString("pt-BR", {
                hour12: false,
                timeZone: "UTC",
            });
        }
        updateExecutiveStrip();
        updateLastSyncRelative();
    }

    function exportOperatorsCsv() {
        var rows = getSortedOperatorsList();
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
            triggerSyncPulse();
            mutateStateRandom();
            applyKpiDom();
            syncChartsFromState(true);
            renderOperatorTable();
            renderQueueWaitBlock();
            setLastSync();
            snapshotWeekly();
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
            document.getElementById("alertsDrawer").classList.remove("open");
            document.getElementById("alertsDrawer").setAttribute("aria-hidden", "true");
            document.getElementById("drawerBackdrop").classList.add("active");
            document.getElementById("navDrawer").classList.add("open");
            document.getElementById("navDrawer").setAttribute("aria-hidden", "false");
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

    var audioCtx = null;

    function playAlertSound(kind) {
        if (!state.soundEnabled) return;
        if (document.body.classList.contains("reduce-fx")) return;
        try {
            var Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            if (!audioCtx) audioCtx = new Ctx();
            if (audioCtx.state === "suspended") audioCtx.resume();
            var o = audioCtx.createOscillator();
            var g = audioCtx.createGain();
            o.connect(g);
            g.connect(audioCtx.destination);
            var t0 = audioCtx.currentTime;
            if (kind === "crit") {
                o.frequency.setValueAtTime(880, t0);
                o.frequency.setValueAtTime(660, t0 + 0.12);
                o.frequency.setValueAtTime(880, t0 + 0.24);
                g.gain.setValueAtTime(0.0001, t0);
                g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.02);
                g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
                o.start(t0);
                o.stop(t0 + 0.46);
            } else {
                o.frequency.setValueAtTime(520, t0);
                g.gain.setValueAtTime(0.0001, t0);
                g.gain.exponentialRampToValueAtTime(0.08, t0 + 0.02);
                g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
                o.start(t0);
                o.stop(t0 + 0.22);
            }
        } catch (e) {}
    }

    function applyTheme(theme) {
        var t = theme === "light" ? "light" : "dark";
        state.theme = t;
        document.body.classList.remove("theme-dark", "theme-light");
        document.body.classList.add(t === "light" ? "theme-light" : "theme-dark");
        var meta = document.getElementById("metaThemeColor");
        if (meta) meta.setAttribute("content", t === "light" ? "#f1f5f9" : "#070a10");
        var icon = document.getElementById("themeToggleIcon");
        if (icon) {
            icon.className = t === "light" ? "fas fa-moon" : "fas fa-sun";
        }
        saveDashPrefs();
    }

    function toggleTheme() {
        applyTheme(state.theme === "light" ? "dark" : "light");
        showToast(
            state.theme === "light" ? "Tema claro ativado." : "Tema escuro ativado."
        );
        if (document.getElementById("snapshotModal").classList.contains("active")) {
            initSnapshotTrendChart();
        }
    }

    function initTheme() {
        applyTheme(state.theme || "dark");
        var btn = document.getElementById("btnThemeToggle");
        if (btn) btn.addEventListener("click", toggleTheme);
        var drawer = document.getElementById("btnDrawerTheme");
        if (drawer) {
            drawer.addEventListener("click", function () {
                toggleTheme();
                closeDrawers();
            });
        }
    }

    function initSoundAlerts() {
        var tg = document.getElementById("soundAlertsToggle");
        if (!tg) return;
        tg.checked = !!state.soundEnabled;
        tg.addEventListener("change", function () {
            state.soundEnabled = this.checked;
            saveDashPrefs();
            showToast(state.soundEnabled ? "Sons de alerta ativados." : "Sons desativados.");
        });
    }

    var deferredPwaPrompt = null;

    function initPwa() {
        if ("serviceWorker" in navigator) {
            navigator.serviceWorker
                .register("./sw.js", { scope: "./" })
                .catch(function () {});
        }
        var banner = document.getElementById("pwaInstallBanner");
        var btnInstall = document.getElementById("btnPwaInstall");
        var btnDismiss = document.getElementById("btnPwaDismiss");
        try {
            if (localStorage.getItem(PWA_DISMISS_KEY) === "1" && banner) {
                banner.hidden = true;
            }
        } catch (e) {}
        window.addEventListener("beforeinstallprompt", function (e) {
            e.preventDefault();
            deferredPwaPrompt = e;
            if (banner) banner.hidden = false;
        });
        if (btnInstall) {
            btnInstall.addEventListener("click", function () {
                if (!deferredPwaPrompt) {
                    showToast(
                        "Use o menu do navegador: Instalar aplicativo / Adicionar à tela inicial."
                    );
                    return;
                }
                deferredPwaPrompt.prompt();
                deferredPwaPrompt.userChoice.then(function () {
                    deferredPwaPrompt = null;
                    if (banner) banner.hidden = true;
                });
            });
        }
        if (btnDismiss && banner) {
            btnDismiss.addEventListener("click", function () {
                banner.hidden = true;
                try {
                    localStorage.setItem(PWA_DISMISS_KEY, "1");
                } catch (e) {}
            });
        }
        window.addEventListener("appinstalled", function () {
            if (banner) banner.hidden = true;
            showToast("Nexus Ops instalado neste dispositivo.");
        });
    }

    function appendLiveWsLog(line) {
        var log = document.getElementById("liveWsLog");
        if (!log) return;
        var row = document.createElement("div");
        row.className = "live-ws-line";
        row.textContent = line;
        log.insertBefore(row, log.firstChild);
        while (log.children.length > 40) log.removeChild(log.lastChild);
    }

    function updateLiveWsUi(st, meta) {
        var dot = document.getElementById("liveWsStatusDot");
        var lbl = document.getElementById("liveWsStatusLabel");
        var stats = document.getElementById("liveWsStats");
        var badge = document.getElementById("liveWsBadge");
        var btnC = document.getElementById("btnWsConnect");
        var btnD = document.getElementById("btnWsDisconnect");
        if (dot) dot.setAttribute("data-state", st === "connected" ? "on" : st === "connecting" ? "wait" : "off");
        if (lbl) {
            lbl.textContent =
                st === "connected"
                    ? "Conectado (simulação)"
                    : st === "connecting"
                    ? "Conectando…"
                    : "Desconectado";
        }
        if (badge) badge.textContent = st;
        if (stats && meta) stats.textContent = meta.msgCount + " mensagens";
        if (btnC) btnC.disabled = st === "connected" || st === "connecting";
        if (btnD) btnD.disabled = st !== "connected" && st !== "connecting";
    }

    function handleNexusLiveMessage(msg) {
        var ts = new Date().toLocaleTimeString("pt-BR", { hour12: false });
        if (msg.type === "system") {
            appendLiveWsLog("[" + ts + "] SYS " + (msg.payload && msg.payload.text));
            return;
        }
        if (msg.type === "heartbeat") {
            appendLiveWsLog("[" + ts + "] ♥ heartbeat");
            return;
        }
        appendLiveWsLog("[" + ts + "] " + msg.type.toUpperCase());
        if (msg.type === "metrics_patch" && msg.payload) {
            if (typeof msg.payload.fila === "number") {
                state.fila = clamp(msg.payload.fila, 0, 45);
            }
            if (typeof msg.payload.latencyMs === "number") {
                rt.latencyMs = clamp(msg.payload.latencyMs, 16, 160);
                setRtHealthUi();
            }
            applyKpiDom();
            syncChartsFromState(true);
            updateRtStripDom();
        } else if (msg.type === "alert" && msg.payload) {
            addAlert(msg.payload.text, msg.payload.level || "info");
        } else if (msg.type === "chamado_incoming" && msg.payload) {
            simulateIncomingChamado(msg.payload);
        }
    }

    function initNexusLiveIntegration() {
        if (!window.NexusLive) return;
        var urlIn = document.getElementById("liveWsUrl");
        var btnC = document.getElementById("btnWsConnect");
        var btnD = document.getElementById("btnWsDisconnect");
        var btnR = document.getElementById("btnWsReconnect");
        var auto = document.getElementById("liveWsAutoReconnect");
        NexusLive.on("status", function (st, meta) {
            updateLiveWsUi(st, meta);
        });
        NexusLive.on("message", handleNexusLiveMessage);
        if (btnC) {
            btnC.addEventListener("click", function () {
                NexusLive.setAutoReconnect(!!(auto && auto.checked));
                NexusLive.connect(urlIn ? urlIn.value : undefined);
                showToast("Abrindo canal simulado…");
            });
        }
        if (btnD) {
            btnD.addEventListener("click", function () {
                NexusLive.disconnect();
            });
        }
        if (btnR) {
            btnR.addEventListener("click", function () {
                NexusLive.setAutoReconnect(true);
                NexusLive.reconnect();
            });
        }
        if (auto) {
            auto.addEventListener("change", function () {
                NexusLive.setAutoReconnect(this.checked);
            });
        }
        updateLiveWsUi(NexusLive.getStatus(), { msgCount: 0 });
    }

    function resizeChartsForViewport() {
        Object.keys(charts).forEach(function (k) {
            var ch = charts[k];
            if (ch && typeof ch.resize === "function") {
                ch.resize();
            }
        });
    }

    var resizeChartTimer = null;
    function onViewportResize() {
        if (resizeChartTimer) clearTimeout(resizeChartTimer);
        resizeChartTimer = setTimeout(resizeChartsForViewport, 160);
    }

    window.NexusDash = NexusDash;

    window.addEventListener("DOMContentLoaded", function () {
        if (!checkAuth()) return;

        initParticles();
        seedOperators();
        loadDashPrefs();
        seedPulseHistory();
        initTheme();
        initSoundAlerts();
        initPwa();
        initNexusLiveIntegration();
        initScenarioMode();
        initHandoffPanel();
        initInsightsExtraPanel();
        initChamadosSystem();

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
        seedHourlyIfNeeded();
        initHourlySpark();
        applyKpiDom();
        renderOperatorTable();
        bindOperatorTableSort();
        var defSort = document.querySelector('.sortable-head[data-sort="recv"]');
        if (defSort) defSort.classList.add("sorted-desc");
        var opSz = document.getElementById("opPageSize");
        if (opSz) opSz.value = String(state.opPageSize);
        applyTableDensityUi();
        setLastSync();
        seedAlerts();
        seedTimeline();
        applyWorkspacePreset(state.workspace, true);
        initWorkspaceStrip();

        setInterval(clockTick, 1000);
        clockTick();

        document.getElementById("btnRefresh").addEventListener("click", function () {
            NexusDash.refreshAll(true);
        });
        document.getElementById("btnPrint").addEventListener("click", function () {
            window.print();
        });
        document.getElementById("btnExportCsv").addEventListener("click", exportOperatorsCsv);
        document.getElementById("opSearch").addEventListener("input", function () {
            state.opPage = 0;
            renderOperatorTable();
        });
        var opPageSizeEl = document.getElementById("opPageSize");
        if (opPageSizeEl) {
            opPageSizeEl.addEventListener("change", function () {
                var v = parseInt(this.value, 10) || 4;
                if ([4, 8, 12, 16].indexOf(v) === -1) v = 4;
                state.opPageSize = v;
                state.opPage = 0;
                renderOperatorTable();
                saveDashPrefs();
            });
        }
        var btnDensity = document.getElementById("btnTableDensity");
        if (btnDensity) {
            btnDensity.addEventListener("click", toggleTableDensity);
        }
        document.getElementById("btnCopySummary").addEventListener("click", copyKpiSummaryToClipboard);
        var btnSnap = document.getElementById("btnExecutiveSnapshot");
        if (btnSnap) {
            btnSnap.addEventListener("click", openExecutiveSnapshotModal);
        }
        document.getElementById("btnExportJson").addEventListener("click", exportDashboardJson);
        document.getElementById("btnExportCdc").addEventListener("click", exportCdcJson);
        document.getElementById("btnHelp").addEventListener("click", openHelpModal);
        document.getElementById("drillModalClose").addEventListener("click", closeDrillModal);
        document.getElementById("helpModalClose").addEventListener("click", closeHelpModal);
        var snapClose = document.getElementById("snapshotModalClose");
        if (snapClose) snapClose.addEventListener("click", closeExecutiveSnapshotModal);
        var snapCopy = document.getElementById("snapshotModalCopy");
        if (snapCopy) {
            snapCopy.addEventListener("click", function () {
                copyTextToClipboard(
                    buildExecutiveSnapshotPlainText(),
                    function () {
                        showToast("Snapshot copiado.");
                    },
                    function () {
                        showToast("Não foi possível copiar.");
                    }
                );
            });
        }
        ["drillModal", "helpModal", "snapshotModal", "chamadoModal"].forEach(function (mid) {
            var node = document.getElementById(mid);
            if (!node) return;
            node.addEventListener("click", function (e) {
                if (e.target === node) {
                    if (mid === "drillModal") closeDrillModal();
                    else if (mid === "helpModal") closeHelpModal();
                    else if (mid === "chamadoModal") closeChamadoModal();
                    else closeExecutiveSnapshotModal();
                }
            });
        });

        var kpiDeck = document.getElementById("kpiDeck");
        if (kpiDeck) {
            kpiDeck.addEventListener("click", function (e) {
                var c = e.target.closest("[data-drill]");
                if (!c) return;
                openKpiDrill(c.getAttribute("data-drill"));
            });
            kpiDeck.addEventListener("keydown", function (e) {
                if (e.key !== "Enter" && e.key !== " ") return;
                var c = e.target.closest("[data-drill]");
                if (!c) return;
                e.preventDefault();
                openKpiDrill(c.getAttribute("data-drill"));
            });
        }

        document.getElementById("periodFilter").addEventListener("change", function () {
            state.periodView = this.value;
            var badge = document.getElementById("periodBadge");
            if (badge) {
                badge.textContent =
                    this.value === "week"
                        ? "Período: Semana (sim.)"
                        : "Período: Hoje";
            }
            showToast(
                this.value === "week"
                    ? "Visão semanal agregada (simulação)."
                    : "Visão intradiária em tempo real."
            );
        });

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
                    ? "Modo foco: apenas KPIs e ligações de hoje."
                    : "Modo foco desligado."
            );
            closeDrawers();
        });

        var btnDrawerHelp = document.getElementById("btnDrawerHelp");
        if (btnDrawerHelp) {
            btnDrawerHelp.addEventListener("click", function () {
                openHelpModal();
                closeDrawers();
            });
        }
        var btnDrawerSnapshot = document.getElementById("btnDrawerSnapshot");
        if (btnDrawerSnapshot) {
            btnDrawerSnapshot.addEventListener("click", function () {
                openExecutiveSnapshotModal();
                closeDrawers();
            });
        }

        document.getElementById("reduceFxToggle").addEventListener("change", function () {
            document.body.classList.toggle("reduce-fx", this.checked);
            showToast(this.checked ? "Efeitos reduzidos." : "Efeitos completos.");
        });

        setupAutoRefresh();

        document.getElementById("btnClearFeed").addEventListener("click", function () {
            activityLog.length = 0;
            renderActivityFeed();
            showToast("Registro local do feed CDC limpo.");
        });

        startRealtimeSimulation();

        window.addEventListener("resize", onViewportResize);
        window.addEventListener("orientationchange", function () {
            setTimeout(resizeChartsForViewport, 300);
        });

        initCommandPalette();
        updatePresenceStrip();
        rotateInsightTicker();
        setInterval(rotateInsightTicker, 12000);
        setInterval(updatePresenceStrip, 10000);
        initScrollReveal();
        initKpiDeckTilt();
        initSessionNoteBar();
        initScrollTopFab();
        initOnboardBanner();
        initMobileBottomNav();
        document.getElementById("btnCommandPalette").addEventListener("click", openCommandPalette);
        var btnDrawerCommand = document.getElementById("btnDrawerCommand");
        if (btnDrawerCommand) {
            btnDrawerCommand.addEventListener("click", function () {
                openCommandPalette();
                closeDrawers();
            });
        }

        document.addEventListener("keydown", function (e) {
            var bg = document.getElementById("commandPaletteBackdrop");
            if (bg && bg.classList.contains("cp-open")) {
                if (e.key === "Escape") {
                    e.preventDefault();
                    closeCommandPalette();
                    return;
                }
            }
            if ((e.ctrlKey || e.metaKey) && (e.code === "KeyK" || e.key === "k")) {
                var tg = e.target && e.target.tagName;
                var tid = e.target && e.target.id;
                if (
                    (tg === "INPUT" || tg === "TEXTAREA" || tg === "SELECT") &&
                    tid !== "commandInput"
                ) {
                    return;
                }
                e.preventDefault();
                toggleCommandPalette();
                return;
            }
            if (
                (e.ctrlKey || e.metaKey) &&
                e.shiftKey &&
                (e.code === "KeyE" || e.key === "E")
            ) {
                var tgE = e.target && e.target.tagName;
                if (tgE === "INPUT" || tgE === "TEXTAREA" || tgE === "SELECT") {
                    return;
                }
                e.preventDefault();
                openExecutiveSnapshotModal();
                return;
            }
            if (e.altKey && (e.code === "KeyO" || e.key === "o" || e.key === "O")) {
                var tgO = e.target && e.target.tagName;
                var tidO = e.target && e.target.id;
                if (
                    (tgO === "INPUT" || tgO === "TEXTAREA" || tgO === "SELECT") &&
                    tidO !== "opSearch"
                ) {
                    return;
                }
                e.preventDefault();
                focusOperatorSearch();
                return;
            }
            if (e.altKey && (e.code === "KeyR" || e.key === "r" || e.key === "R")) {
                e.preventDefault();
                NexusDash.refreshAll(true);
            }
            if (e.key === "Escape") {
                closeSecondaryModals();
                closeDrawers();
                closeModal();
            }
            if (e.key === "?" || (e.shiftKey && e.key === "/")) {
                var tag = (e.target && e.target.tagName) || "";
                if (
                    tag !== "INPUT" &&
                    tag !== "TEXTAREA" &&
                    tag !== "SELECT"
                ) {
                    e.preventDefault();
                    openHelpModal();
                }
            }
        });

    });
})();
