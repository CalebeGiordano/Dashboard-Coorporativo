/**
 * Nexus Live — simulador de WebSocket / API em tempo real (demonstração local).
 * Não abre conexão real; emula push de eventos como um backend de operações.
 */
(function (global) {
    "use strict";

    var DEFAULT_URL = "wss://nexus-sim.local/v1/operations";

    var status = "disconnected";
    var endpoint = DEFAULT_URL;
    var timer = null;
    var reconnectTimer = null;
    var msgCount = 0;
    var autoReconnect = true;
    var listeners = { message: [], status: [] };

    var EVENT_TYPES = [
        {
            type: "metrics_patch",
            weight: 4,
            build: function () {
                return {
                    type: "metrics_patch",
                    payload: {
                        fila: Math.max(0, Math.round(Math.random() * 28)),
                        latencyMs: Math.round(20 + Math.random() * 80),
                    },
                };
            },
        },
        {
            type: "alert",
            weight: 2,
            build: function () {
                var levels = ["info", "warn", "warn", "crit"];
                var texts = [
                    "WS: pico de fila detectado no skill DETRAN.",
                    "WS: latência de ingestão acima do baseline móvel.",
                    "WS: reconciliação de lote concluída.",
                    "WS: incidente correlacionado — prioridade elevada.",
                ];
                return {
                    type: "alert",
                    payload: {
                        text: texts[Math.floor(Math.random() * texts.length)],
                        level: levels[Math.floor(Math.random() * levels.length)],
                    },
                };
            },
        },
        {
            type: "chamado_incoming",
            weight: 1,
            build: function () {
                return {
                    type: "chamado_incoming",
                    payload: {
                        title: "Chamado via stream — revisão de SLA",
                        body: "Evento originado pelo canal simulado. Validar fila e headcount.",
                        priority: Math.random() < 0.25 ? "critica" : "alta",
                        queue: "DETRAN",
                        from: "NOC / Infraestrutura",
                    },
                };
            },
        },
        {
            type: "heartbeat",
            weight: 3,
            build: function () {
                return {
                    type: "heartbeat",
                    payload: { ts: Date.now(), seq: msgCount },
                };
            },
        },
    ];

    function emitStatus() {
        listeners.status.forEach(function (fn) {
            try {
                fn(status, { endpoint: endpoint, msgCount: msgCount });
            } catch (e) {}
        });
    }

    function emitMessage(msg) {
        msgCount += 1;
        listeners.message.forEach(function (fn) {
            try {
                fn(msg);
            } catch (e) {}
        });
    }

    function pickEvent() {
        var total = 0;
        EVENT_TYPES.forEach(function (e) {
            total += e.weight;
        });
        var r = Math.random() * total;
        var acc = 0;
        for (var i = 0; i < EVENT_TYPES.length; i++) {
            acc += EVENT_TYPES[i].weight;
            if (r <= acc) return EVENT_TYPES[i].build();
        }
        return EVENT_TYPES[0].build();
    }

    function stopTimers() {
        if (timer) {
            clearInterval(timer);
            timer = null;
        }
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
    }

    function setStatus(next) {
        status = next;
        emitStatus();
    }

    function startPushLoop() {
        stopTimers();
        timer = setInterval(function () {
            if (status !== "connected") return;
            emitMessage(pickEvent());
        }, 3200 + Math.floor(Math.random() * 2000));
    }

    function scheduleReconnect() {
        if (!autoReconnect || status === "connected") return;
        reconnectTimer = setTimeout(function () {
            if (status === "disconnected") NexusLive.connect(endpoint);
        }, 4500);
    }

    var NexusLive = {
        getStatus: function () {
            return status;
        },
        getEndpoint: function () {
            return endpoint;
        },
        getMessageCount: function () {
            return msgCount;
        },
        setAutoReconnect: function (v) {
            autoReconnect = !!v;
        },
        on: function (event, fn) {
            if (listeners[event] && typeof fn === "function") {
                listeners[event].push(fn);
            }
        },
        connect: function (url) {
            stopTimers();
            endpoint = (url || DEFAULT_URL).trim() || DEFAULT_URL;
            setStatus("connecting");
            setTimeout(function () {
                setStatus("connected");
                msgCount = 0;
                emitMessage({
                    type: "system",
                    payload: {
                        text: "Handshake OK · canal " + endpoint,
                    },
                });
                startPushLoop();
            }, 600 + Math.floor(Math.random() * 400));
        },
        disconnect: function () {
            stopTimers();
            autoReconnect = false;
            setStatus("disconnected");
            emitMessage({
                type: "system",
                payload: { text: "Canal encerrado pelo operador." },
            });
        },
        reconnect: function () {
            autoReconnect = true;
            NexusLive.connect(endpoint);
        },
    };

    global.NexusLive = NexusLive;
})(typeof window !== "undefined" ? window : this);
