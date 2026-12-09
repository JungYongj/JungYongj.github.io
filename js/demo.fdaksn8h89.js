// 개발 도구 체험판: 브라우저 안에서만 도는 가짜 데이터 데모 (서버·네트워크 호출 없음)
(function () {
	"use strict";

	// ---------- 공통 ----------
	function h(tag, attrs, kids) {
		var el = document.createElement(tag);
		if (attrs) {
			Object.keys(attrs).forEach(function (k) {
				var v = attrs[k];
				if (v === null || v === undefined || v === false) { return; }
				if (k === "class") { el.className = v; }
				else if (k === "text") { el.textContent = v; }
				else if (k.slice(0, 2) === "on") { el.addEventListener(k.slice(2), v); }
				else { el.setAttribute(k, v === true ? "" : v); }
			});
		}
		(kids || []).forEach(function (c) {
			if (c === null || c === undefined || c === false) { return; }
			el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
		});
		return el;
	}
	function clear(el) { while (el.firstChild) { el.removeChild(el.firstChild); } }
	function now() {
		var d = new Date();
		function p(n) { return (n < 10 ? "0" : "") + n; }
		return p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
	}
	function wait(ms) { return new Promise(function (r) { window.setTimeout(r, ms); }); }
	function badge(kind, text) {
		var icon = { ok: "✓", ng: "✕", warn: "!", run: "…", idle: "·", lock: "🔒" }[kind] || "·";
		return h("span", { class: "demo-badge is-" + kind }, [h("span", { class: "demo-badge-icon", "aria-hidden": "true", text: icon }), text]);
	}
	function tabs(root, names, onChange) {
		var bar = h("div", { class: "demo-tabs", role: "tablist" });
		var btns = names.map(function (n, i) {
			var b = h("button", { type: "button", role: "tab", class: "demo-tab", "aria-selected": i === 0 ? "true" : "false", text: n });
			b.addEventListener("click", function () {
				btns.forEach(function (x) { x.setAttribute("aria-selected", x === b ? "true" : "false"); });
				onChange(i);
			});
			bar.appendChild(b);
			return b;
		});
		root.appendChild(bar);
		return bar;
	}
	function field(label, input, hint) {
		return h("label", { class: "demo-field" }, [h("span", { class: "demo-field-label" }, [label]), input, hint ? h("small", { class: "muted", text: hint }) : null]);
	}
	function select(options, value) {
		var s = h("select", { class: "demo-input" });
		options.forEach(function (o) {
			var opt = h("option", { value: o[0], text: o[1] });
			if (o[0] === value) { opt.selected = true; }
			s.appendChild(opt);
		});
		return s;
	}
	function table(head, rows, changed) {
		var t = h("table", { class: "demo-table" });
		t.appendChild(h("thead", null, [h("tr", null, head.map(function (x) { return h("th", { text: x }); }))]));
		var tb = h("tbody");
		rows.forEach(function (r, ri) {
			tb.appendChild(h("tr", null, r.map(function (c, ci) {
				var isChanged = changed && changed[ri] && changed[ri][ci];
				return h("td", { class: isChanged ? "is-changed" : null }, [String(c), isChanged ? h("span", { class: "demo-changed", text: " ← 바뀜" }) : null]);
			})));
		});
		t.appendChild(tb);
		return h("div", { class: "demo-table-wrap" }, [t]);
	}

	// ---------- TC 시뮬레이터 ----------
	var SEGS = ["SP", "SPI", "AOI", "MARKING", "XRAY", "완료"];
	var IFS = [
		{ id: "JIG_INFO_REQUEST", name: "지그 정보 조회", seg: null, read: true, fields: ["PLANT_ID", "EQUIPMENT_ID", "JIG_ID"] },
		{ id: "SP_RESULT", name: "솔더 인쇄 결과", seg: "SP", fields: ["PLANT_ID", "EQUIPMENT_ID", "JIG_ID", "RESULT"] },
		{ id: "SPI_RESULT", name: "솔더 검사 결과", seg: "SPI", fields: ["PLANT_ID", "EQUIPMENT_ID", "JIG_ID", "RESULT"] },
		{ id: "AOI_RESULT", name: "외관 검사 결과", seg: "AOI", fields: ["PLANT_ID", "EQUIPMENT_ID", "JIG_ID", "RESULT", "NG_SERIAL"] },
		{ id: "MARKING_RESULT", name: "마킹 결과", seg: "MARKING", fields: ["PLANT_ID", "EQUIPMENT_ID", "JIG_ID", "RESULT"] },
		{ id: "XRAY_RESULT", name: "X-Ray 결과", seg: "XRAY", fields: ["PLANT_ID", "EQUIPMENT_ID", "JIG_ID", "RESULT"] }
	];
	var EQUIP = { SP: "EQ-SP-01", SPI: "EQ-SPI-01", AOI: "EQ-AOI-01", MARKING: "EQ-MK-01", XRAY: "EQ-XR-01" };
	var REQUIRED = { NG_SERIAL: false };

	function tcDemo(root) {
		var st;
		function fresh() {
			var jigs = {};
			["JIG-0001", "JIG-0002"].forEach(function (j, ji) {
				jigs[j] = { seg: "SP", sns: [1, 2, 3, 4].map(function (n) { return { sn: "SN-" + (ji + 1) + "00" + n, seg: "SP", state: "RUN", ng: "" }; }) };
			});
			st = {
				target: "virtual", unlockUntil: 0, jigs: jigs, log: [],
				common: { PLANT_ID: "P100", JIG_ID: "JIG-0001" },
				rules: {}, lastBefore: null, lastAfter: null
			};
			IFS.forEach(function (f) { st.rules[f.id] = "ok"; });
		}
		fresh();

		root.appendChild(h("p", { class: "demo-note" }, ["실제 프로그램을 줄인 체험판입니다. 모든 값은 가짜이며, 보내기는 이 페이지 안의 ", h("b", { text: "가상 MES" }), "가 처리합니다."]));

		// 보낼 곳 줄
		var targetSel = select([["virtual", "가상 MES (체험)"], ["dev", "개발 서버 (잠금)"], ["prod", "운영 서버"]], "virtual");
		var lockBtn = h("button", { type: "button", class: "demo-btn demo-btn-ghost" });
		var lockInfo = h("span", { class: "demo-lockinfo" });
		var topBar = h("div", { class: "demo-bar" }, [field("보낼 곳", targetSel), lockBtn, lockInfo,
			h("button", { type: "button", class: "demo-btn demo-btn-ghost demo-reset", text: "처음 상태로", onclick: function () { fresh(); targetSel.value = "virtual"; renderAll(); } })]);
		root.appendChild(topBar);
		var timer = null;
		function renderLock() {
			var left = Math.max(0, Math.round((st.unlockUntil - Date.now()) / 1000));
			clear(lockInfo);
			if (st.target === "prod") {
				lockBtn.hidden = true;
				lockInfo.appendChild(badge("ng", "막은 주소 — 잠금을 풀어도 보낼 수 없습니다"));
			} else if (st.target === "dev") {
				lockBtn.hidden = false;
				lockBtn.textContent = left > 0 ? "다시 잠그기" : "잠금 풀기 (15분)";
				lockInfo.appendChild(left > 0 ? badge("warn", "데이터 변경 I/F 열림 · " + Math.floor(left / 60) + "분 " + (left % 60) + "초 남음") : badge("lock", "조회 I/F만 보낼 수 있습니다"));
			} else {
				lockBtn.hidden = true;
				lockInfo.appendChild(badge("ok", "DB 없이 순서와 데이터를 익히는 곳"));
			}
		}
		lockBtn.addEventListener("click", function () {
			st.unlockUntil = st.unlockUntil > Date.now() ? 0 : Date.now() + 15 * 60 * 1000;
			renderLock();
		});
		targetSel.addEventListener("change", function () { st.target = targetSel.value; st.unlockUntil = 0; renderLock(); });
		if (!timer) { timer = window.setInterval(function () { if (root.isConnected && st.target === "dev") { renderLock(); } }, 1000); }

		var panes = [];
		tabs(root, ["I/F 실행", "시나리오", "가상 MES 설정"], function (i) { panes.forEach(function (p, pi) { p.hidden = pi !== i; }); });
		var paneIf = h("div", { class: "demo-pane" }); var paneSc = h("div", { class: "demo-pane", hidden: true }); var paneMes = h("div", { class: "demo-pane", hidden: true });
		panes = [paneIf, paneSc, paneMes];
		panes.forEach(function (p) { root.appendChild(p); });

		// 가상 MES 판정
		function mesHandle(def, req) {
			var rule = st.rules[def.id];
			if (rule === "noresp") { return { wait: 1500, res: null }; }
			if (rule === "reject") { return { wait: 300, res: { RESULT_CODE: "NG", MESSAGE: "가상 MES 설정: 거절로 응답" } }; }
			var missing = def.fields.filter(function (f) { return REQUIRED[f] !== false && !String(req[f] || "").trim(); });
			if (missing.length) { return { wait: 300, res: { RESULT_CODE: "NG", MESSAGE: "필수 값 없음: " + missing.join(", ") } }; }
			if (req.PLANT_ID !== "P100") { return { wait: 300, res: { RESULT_CODE: "NG", MESSAGE: "없는 공장입니다: " + req.PLANT_ID } }; }
			var jig = st.jigs[String(req.JIG_ID).trim()];
			if (!jig) { return { wait: 300, res: { RESULT_CODE: "NG", MESSAGE: "없는 지그입니다: " + req.JIG_ID } }; }
			var delay = rule === "delay" ? 2200 : 350;
			if (def.read) {
				return { wait: delay, res: { RESULT_CODE: "OK", JIG_ID: req.JIG_ID, SEGMENT: jig.seg, SERIALS: jig.sns.map(function (s) { return s.sn; }) } };
			}
			if (jig.seg !== def.seg) {
				return { wait: delay, res: { RESULT_CODE: "NG", MESSAGE: "공정 순서가 아닙니다 (지금 공정: " + jig.seg + ")" } };
			}
			if (req.RESULT !== "OK" && req.RESULT !== "NG") {
				return { wait: delay, res: { RESULT_CODE: "NG", MESSAGE: "RESULT 는 OK 또는 NG 입니다" } };
			}
			var next = SEGS[SEGS.indexOf(def.seg) + 1];
			var ngSn = String(req.NG_SERIAL || "").trim();
			jig.sns.forEach(function (s) {
				if (s.state === "NG") { return; }
				if ((req.RESULT === "NG" && !ngSn) || (ngSn && s.sn === ngSn)) { s.state = "NG"; s.ng = def.seg; return; }
				s.seg = next; s.state = next === "완료" ? "END" : "RUN";
			});
			jig.seg = next;
			return { wait: delay, res: { RESULT_CODE: "OK", JIG_ID: req.JIG_ID, NEXT_SEGMENT: next } };
		}
		function snapshot(jigId) {
			var jig = st.jigs[jigId];
			return jig ? jig.sns.map(function (s) { return [s.sn, s.seg, s.state, s.ng || "-"]; }) : [];
		}
		function guard(def) {
			if (st.target === "prod") { return "운영 서버 주소는 막아 두었습니다. 잠금을 풀어도 보낼 수 없습니다."; }
			if (st.target === "dev" && !def.read && st.unlockUntil <= Date.now()) { return "데이터를 바꾸는 I/F입니다. [잠금 풀기]를 먼저 눌러 주세요."; }
			return null;
		}
		function send(def, req) {
			var blocked = guard(def);
			var jigId = String(req.JIG_ID || "").trim();
			var before = snapshot(jigId);
			if (blocked) { return Promise.resolve({ blocked: blocked, before: before, after: before }); }
			var r = mesHandle(def, req);
			return wait(r.wait).then(function () {
				return { res: r.res, timeout: r.res === null, before: before, after: snapshot(jigId) };
			});
		}

		// I/F 실행 화면
		var ifSel = select(IFS.map(function (f) { return [f.id, f.id + " · " + f.name + (f.read ? " (조회)" : "")]; }), "SP_RESULT");
		var form = h("div", { class: "demo-form" });
		var sendBtn = h("button", { type: "button", class: "demo-btn", text: "보내기" });
		var out = h("div", { class: "demo-out" });
		paneIf.appendChild(h("div", { class: "demo-grid" }, [
			h("div", { class: "demo-col" }, [field("I/F", ifSel, "고르면 항목과 공통 값이 채워집니다"), form, sendBtn]),
			h("div", { class: "demo-col" }, [out])
		]));
		var inputs = {};
		function renderForm() {
			clear(form); inputs = {};
			var def = IFS.find(function (f) { return f.id === ifSel.value; });
			def.fields.forEach(function (f) {
				var v = f === "EQUIPMENT_ID" ? (def.seg ? EQUIP[def.seg] : "EQ-SP-01") : f === "RESULT" ? "OK" : (st.common[f] || "");
				var inp = f === "RESULT" ? select([["OK", "OK"], ["NG", "NG"]], v) : h("input", { class: "demo-input", value: v, spellcheck: "false", autocomplete: "off" });
				inputs[f] = inp;
				form.appendChild(field(f + (REQUIRED[f] === false ? "" : " *"), inp, f === "NG_SERIAL" ? "비우면 전체, 넣으면 그 SN만 불량" : f === "JIG_ID" ? "공통 값: 한 번 바꾸면 다른 I/F에도 들어갑니다" : null));
				if (f === "JIG_ID" || f === "PLANT_ID") { inp.addEventListener("input", function () { st.common[f] = inp.value; }); }
			});
		}
		ifSel.addEventListener("change", renderForm);
		sendBtn.addEventListener("click", function () {
			var def = IFS.find(function (f) { return f.id === ifSel.value; });
			var req = { MESSAGE_NAME: def.id };
			def.fields.forEach(function (f) { req[f] = inputs[f].value; });
			sendBtn.disabled = true;
			clear(out); out.appendChild(h("p", null, [badge("run", "보내는 중…")]));
			send(def, req).then(function (r) {
				sendBtn.disabled = false;
				clear(out);
				var verdict = r.blocked ? badge("lock", "보내지 않음") : r.timeout ? badge("warn", "응답 없음 (시간 초과)") : r.res.RESULT_CODE === "OK" ? badge("ok", "정상") : badge("ng", "거절");
				out.appendChild(h("div", { class: "demo-verdict" }, [verdict, r.blocked ? h("span", { text: r.blocked }) : (r.res && r.res.MESSAGE ? h("strong", { text: r.res.MESSAGE }) : null)]));
				out.appendChild(h("p", { class: "demo-sub", text: r.blocked ? "보내려던 값" : "보낸 값" }));
				out.appendChild(h("pre", { class: "demo-pre", text: JSON.stringify(req, null, 2) }));
				if (r.res) {
					out.appendChild(h("p", { class: "demo-sub", text: "응답" }));
					out.appendChild(h("pre", { class: "demo-pre", text: JSON.stringify(r.res, null, 2) }));
				}
				if (r.before.length) {
					var changed = r.after.map(function (row, i) { return row.map(function (c, ci) { return r.before[i] && r.before[i][ci] !== c; }); });
					out.appendChild(h("p", { class: "demo-sub", text: "DB 확인 — 보낸 뒤 (" + String(req.JIG_ID).trim() + " 안 SN)" }));
					out.appendChild(table(["SN", "공정", "상태", "불량 공정"], r.after, changed));
				}
			});
		});

		// 시나리오
		var ngAoi = h("input", { type: "checkbox" });
		var rejectMk = h("input", { type: "checkbox" });
		var scJig = select([["JIG-0001", "JIG-0001"], ["JIG-0002", "JIG-0002"]], "JIG-0002");
		var runBtn = h("button", { type: "button", class: "demo-btn", text: "처음부터 실행" });
		var contBtn = h("button", { type: "button", class: "demo-btn demo-btn-ghost", text: "멈춘 단계부터 이어서", hidden: true });
		var steps = h("ol", { class: "demo-steps" });
		var summary = h("div", { class: "demo-out" });
		paneSc.appendChild(h("p", { class: "muted demo-small", text: "지그 하나를 SP → SPI → AOI → 마킹 → X-Ray 순서로 보냅니다. 앞 단계 응답의 다음 공정을 확인하며 넘어갑니다." }));
		paneSc.appendChild(h("div", { class: "demo-bar" }, [field("지그", scJig),
			h("label", { class: "demo-check" }, [ngAoi, " AOI에서 SN 하나 불량 섞기"]),
			h("label", { class: "demo-check" }, [rejectMk, " 가상 MES가 마킹을 거절"]), runBtn, contBtn]));
		paneSc.appendChild(h("div", { class: "demo-grid" }, [steps, summary]));
		var stepDefs = IFS.filter(function (f) { return !f.read; });
		var stopAt = -1;
		function drawSteps(states) {
			clear(steps);
			stepDefs.forEach(function (d, i) {
				var s = states[i] || { k: "idle", t: "대기" };
				steps.appendChild(h("li", { class: "demo-step is-" + s.k }, [badge(s.k, s.t), h("b", { text: d.seg }), h("span", { class: "muted", text: " " + d.id }), s.msg ? h("div", { class: "demo-step-msg", text: s.msg }) : null]));
			});
		}
		var states = [];
		drawSteps(states);
		function runFrom(startIdx) {
			runBtn.disabled = true; contBtn.hidden = true; clear(summary);
			st.rules.MARKING_RESULT = rejectMk.checked ? "reject" : "ok";
			var jigId = scJig.value;
			var t0 = Date.now();
			var chain = Promise.resolve(true);
			stepDefs.forEach(function (d, i) {
				if (i < startIdx) { return; }
				chain = chain.then(function (go) {
					if (!go) { return false; }
					states[i] = { k: "run", t: "보내는 중" }; drawSteps(states);
					var req = { MESSAGE_NAME: d.id, PLANT_ID: "P100", EQUIPMENT_ID: EQUIP[d.seg], JIG_ID: jigId, RESULT: "OK" };
					if (d.id === "AOI_RESULT") { req.NG_SERIAL = ngAoi.checked ? st.jigs[jigId].sns[1].sn : ""; }
					return wait(350).then(function () { return send(d, req); }).then(function (r) {
						if (r.blocked || r.timeout || r.res.RESULT_CODE !== "OK") {
							states[i] = { k: "ng", t: r.blocked ? "보내지 않음" : "거절", msg: r.blocked || (r.res ? r.res.MESSAGE : "응답 없음") };
							stopAt = i; drawSteps(states); return false;
						}
						states[i] = { k: "ok", t: "정상", msg: "다음 공정 → " + r.res.NEXT_SEGMENT + (req.NG_SERIAL ? " · 불량 " + req.NG_SERIAL : "") };
						drawSteps(states); return true;
					});
				});
			});
			chain.then(function (allOk) {
				runBtn.disabled = false;
				var okN = states.filter(function (s) { return s && s.k === "ok"; }).length;
				clear(summary);
				summary.appendChild(h("div", { class: "demo-verdict" }, [allOk ? badge("ok", "시나리오 끝") : badge("ng", "중간에 멈춤"), h("span", { text: okN + " / " + stepDefs.length + " 단계 정상 · " + ((Date.now() - t0) / 1000).toFixed(1) + "초" })]));
				if (!allOk) {
					summary.appendChild(h("p", { class: "demo-small", text: "원인을 고친 뒤(예: 「가상 MES가 마킹을 거절」 체크 해제) 멈춘 단계부터 이어서 보낼 수 있습니다. 앞 단계는 다시 보내지 않습니다." }));
					contBtn.hidden = false;
				}
				summary.appendChild(h("p", { class: "demo-sub", text: "DB 확인 — " + jigId + " 안 SN" }));
				summary.appendChild(table(["SN", "공정", "상태", "불량 공정"], snapshot(jigId)));
			});
		}
		runBtn.addEventListener("click", function () {
			var jig = st.jigs[scJig.value];
			jig.seg = "SP"; jig.sns.forEach(function (s) { s.seg = "SP"; s.state = "RUN"; s.ng = ""; });
			states = []; stopAt = -1; runFrom(0);
		});
		contBtn.addEventListener("click", function () { if (stopAt >= 0) { runFrom(stopAt); } });

		// 가상 MES 설정
		var rulesBox = h("div", { class: "demo-rules" });
		paneMes.appendChild(h("p", { class: "muted demo-small", text: "I/F마다 가상 MES가 어떻게 답할지 정합니다. 실제 MES가 없어도 거절·무응답·지연 상황을 미리 시험할 수 있습니다." }));
		paneMes.appendChild(rulesBox);
		function renderRules() {
			clear(rulesBox);
			IFS.forEach(function (f) {
				var s = select([["ok", "정상 처리"], ["reject", "거절"], ["noresp", "응답 없음"], ["delay", "늦게 응답 (2초)"]], st.rules[f.id]);
				s.addEventListener("change", function () { st.rules[f.id] = s.value; if (f.id === "MARKING_RESULT") { rejectMk.checked = s.value === "reject"; } });
				rulesBox.appendChild(field(f.id, s, f.name));
			});
		}

		function renderAll() { renderLock(); renderForm(); renderRules(); clear(out); states = []; drawSteps(states); clear(summary); contBtn.hidden = true; rejectMk.checked = false; ngAoi.checked = false; }
		renderAll();
	}

	// ---------- Code128 (B) ----------
	var C128 = ["212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141", "114131", "311141", "411131", "211412", "211214", "211232", "2331112"];
	function code128(text, opts) {
		opts = opts || {};
		var codes = [104];
		for (var i = 0; i < text.length; i++) {
			var c = text.charCodeAt(i);
			if (c < 32 || c > 126) { c = 63; }
			codes.push(c - 32);
		}
		var sum = 104;
		for (var j = 1; j < codes.length; j++) { sum += codes[j] * j; }
		codes.push(sum % 103);
		codes.push(106);
		var x = 10, rects = [];
		codes.forEach(function (code) {
			var p = C128[code];
			for (var k = 0; k < p.length; k++) {
				var w = +p[k];
				if (k % 2 === 0) { rects.push('<rect x="' + x + '" y="0" width="' + w + '" height="50"/>'); }
				x += w;
			}
		});
		var width = x + 10;
		var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + width + ' 50" preserveAspectRatio="none" class="demo-c128" role="img" aria-label="바코드 ' + text + '"><rect width="' + width + '" height="50" fill="#fff"/><g fill="#000">' + rects.join("") + "</g></svg>";
		var wrap = h("div", { class: "demo-barcode" + (opts.small ? " is-small" : "") });
		wrap.innerHTML = svg;
		wrap.appendChild(h("code", { text: text }));
		return wrap;
	}

	// ---------- 한글 자판 → 영문 (MES 와 같은 규칙) ----------
	var CHO = ["r", "R", "s", "e", "E", "f", "a", "q", "Q", "t", "T", "d", "w", "W", "c", "z", "x", "v", "g"];
	var JUNG = ["k", "o", "i", "O", "j", "p", "u", "P", "h", "hk", "ho", "hl", "y", "n", "nj", "np", "nl", "b", "m", "ml", "l"];
	var JONG = ["", "r", "R", "rt", "s", "sw", "sg", "e", "f", "fr", "fa", "fq", "ft", "fx", "fv", "fg", "a", "q", "qt", "t", "T", "d", "w", "c", "z", "x", "v", "g"];
	var COMPAT = ["r", "R", "rt", "s", "sw", "sg", "e", "E", "f", "fr", "fa", "fq", "ft", "fx", "fv", "fg", "a", "q", "Q", "qt", "t", "T", "d", "w", "W", "c", "z", "x", "v", "g", "k", "o", "i", "O", "j", "p", "u", "P", "h", "hk", "ho", "hl", "y", "n", "nj", "np", "nl", "b", "m", "ml", "l"];
	function korToEng(s) {
		var out = "", had = false;
		for (var i = 0; i < s.length; i++) {
			var c = s.charCodeAt(i);
			if (c >= 0xAC00 && c <= 0xD7A3) { var n = c - 0xAC00; out += CHO[Math.floor(n / 588)] + JUNG[Math.floor((n % 588) / 28)] + JONG[n % 28]; had = true; }
			else if (c >= 0x3131 && c <= 0x3163) { out += COMPAT[c - 0x3131]; had = true; }
			else { out += s[i]; }
		}
		return { text: had ? out.toUpperCase() : s, converted: had };
	}

	// ---------- 현장 라벨 테스트 ----------
	var DB = [
		{ code: "WO-24-0001", kind: "작업지시", title: "PCB 조립 작업지시", state: "진행 중", detail: "품목 ITEM-PCB-01 · 계획 100 · 공정 SMT" },
		{ code: "LOT-A-0001", kind: "자재 재고", title: "메인 PCB 자재", state: "사용 가능", detail: "품목 PCB-RAW-01 · 수량 100 · 창고 W100" },
		{ code: "LOT-B-0007", kind: "자재 재고", title: "커넥터 릴", state: "투입 중", detail: "품목 CON-08P · 수량 9,800 · 창고 W100" },
		{ code: "JIG-0001", kind: "지그", title: "SMT 지그", state: "사용 중", detail: "SN 4개 담김 · 사용 37 / 1,000회" },
		{ code: "MAG-01", kind: "매거진", title: "베이킹 매거진", state: "비어 있음", detail: "지그 0개" },
		{ code: "SN-1001", kind: "재공 SN", title: "PCB 제품 SN", state: "AOI 대기", detail: "작업지시 WO-24-0001 · 지그 JIG-0001" },
		{ code: "BOX-IN-0001", kind: "포장 박스", title: "IN Box", state: "포장 전", detail: "담을 수량 5" }
	];
	var FLOW = [
		{ screen: "자재 투입", title: "작업지시 → 자재 LOT", codes: ["WO-24-0001", "LOT-A-0001", "LOT-B-0007"] },
		{ screen: "지그 투입", title: "작업지시 → 메인 LOT → 지그", codes: ["WO-24-0001", "LOT-A-0001", "JIG-0001"] },
		{ screen: "개별 실적", title: "지그 안 SN", codes: ["SN-1001"] },
		{ screen: "베이킹", title: "매거진", codes: ["MAG-01"] },
		{ screen: "포장", title: "IN Box → SN", codes: ["BOX-IN-0001", "SN-1001"] }
	];
	function find(code) { return DB.filter(function (r) { return r.code === code; }); }

	function labelDemo(root) {
		root.appendChild(h("p", { class: "demo-note" }, ["실제 프로그램을 줄인 체험판입니다. 바코드를 ", h("b", { text: "누르면 스캔한 것" }), "으로 칩니다. 모니터에 띄운 바코드를 진짜 스캐너로 찍어도 아래 스캔 칸에 들어갑니다."]));
		var scanInput = h("input", { class: "demo-input demo-scan", placeholder: "여기에 스캔하거나 입력 후 Enter", spellcheck: "false", autocomplete: "off", "aria-label": "스캔 칸" });
		var sample = h("button", { type: "button", class: "demo-btn demo-btn-ghost", text: "한글 자판으로 찍힌 값 넣어 보기" });
		var countBox = h("span", { class: "demo-lockinfo" });
		root.appendChild(h("div", { class: "demo-bar" }, [field("스캔", scanInput), sample, countBox]));
		var panes = [];
		tabs(root, ["흐름 시트", "자재 현품표", "스캔 확인"], function (i) { panes.forEach(function (p, pi) { p.hidden = pi !== i; }); });
		var pFlow = h("div", { class: "demo-pane" }), pLabel = h("div", { class: "demo-pane", hidden: true }), pScan = h("div", { class: "demo-pane", hidden: true });
		panes = [pFlow, pLabel, pScan];
		panes.forEach(function (p) { root.appendChild(p); });

		var scanned = {}, total = 0, log = [];
		var allBarcodes = [];
		FLOW.forEach(function (s, si) {
			var box = h("div", { class: "demo-flow-step" }, [h("div", { class: "demo-flow-head" }, [h("span", { class: "demo-flow-no", text: String(si + 1) }), h("b", { text: s.screen }), h("span", { class: "muted", text: " " + s.title })])]);
			var row = h("div", { class: "demo-flow-codes" });
			s.codes.forEach(function (c, ci) {
				var bc = code128(c, { small: true });
				var cell = h("button", { type: "button", class: "demo-flow-code", "data-code": c, title: "누르면 스캔" }, [h("span", { class: "demo-flow-ord", text: String(ci + 1) }), h("small", { text: find(c)[0].kind }), bc]);
				cell.addEventListener("click", function () { doScan(c, "바코드 누름"); });
				allBarcodes.push(cell); total++;
				row.appendChild(cell);
			});
			box.appendChild(row);
			pFlow.appendChild(box);
		});

		var lotSel = select(DB.filter(function (r) { return r.kind === "자재 재고"; }).map(function (r) { return [r.code, r.code + " · " + r.title]; }), "LOT-A-0001");
		var labelBox = h("div", { class: "demo-label-wrap" });
		pLabel.appendChild(h("div", { class: "demo-bar" }, [field("재고 LOT", lotSel)]));
		pLabel.appendChild(labelBox);
		function drawLabel() {
			clear(labelBox);
			var r = find(lotSel.value)[0];
			var parts = r.detail.split(" · ");
			var lab = h("div", { class: "demo-label", title: "인쇄 크기 100 × 60 mm" }, [
				h("div", { class: "demo-label-head" }, [h("b", { text: "자재 현품표" }), h("small", { text: "P100 · " + new Date().toISOString().slice(0, 10) })]),
				h("dl", null, [h("dt", { text: "LOT" }), h("dd", { text: r.code }), h("dt", { text: "품목" }), h("dd", { text: parts[0].replace("품목 ", "") }), h("dt", { text: "수량" }), h("dd", { text: parts[1].replace("수량 ", "") }), h("dt", { text: "창고" }), h("dd", { text: parts[2].replace("창고 ", "") })]),
				code128(r.code)
			]);
			lab.addEventListener("click", function () { doScan(r.code, "라벨 누름"); });
			labelBox.appendChild(lab);
			labelBox.appendChild(h("p", { class: "muted demo-small", text: "실제 프로그램은 DB의 지금 값으로 라벨 틀(HTML)을 채워 인쇄 크기(mm) 그대로 만들고, QR·DataMatrix도 함께 씁니다." }));
		}
		lotSel.addEventListener("change", drawLabel);
		drawLabel();

		var result = h("div", { class: "demo-out" });
		var logBox = h("div");
		pScan.appendChild(result);
		pScan.appendChild(logBox);
		result.appendChild(h("p", { class: "muted", text: "흐름 시트의 바코드를 누르거나 스캔 칸에 값을 넣어 보세요." }));

		function drawCount() {
			var n = Object.keys(scanned).length;
			clear(countBox);
			countBox.appendChild(badge(n === total ? "ok" : "idle", "흐름 시트 바코드 " + n + " / " + total + " 스캔 확인"));
		}
		drawCount();

		function doScan(raw, how) {
			var conv = korToEng(raw.trim());
			var code = conv.text.trim();
			var rows = find(code);
			allBarcodes.forEach(function (b) { if (b.getAttribute("data-code") === code) { b.classList.add("is-scanned"); scanned[b.getAttribute("data-code") + "#" + allBarcodes.indexOf(b)] = true; } });
			drawCount();
			clear(result);
			result.appendChild(h("div", { class: "demo-verdict" }, [rows.length ? badge("ok", "찾음") : badge("ng", "없음"), h("strong", { text: code }), conv.converted ? h("span", { class: "muted", text: " (한글 자판 「" + raw + "」 → 영문으로 바꿈)" }) : null]));
			if (rows.length) {
				result.appendChild(table(["종류", "이름", "지금 상태", "자세히"], rows.map(function (r) { return [r.kind, r.title, r.state, r.detail]; })));
			}
			log.unshift([now(), how, raw, rows.length ? rows[0].kind : "없음"]);
			clear(logBox);
			logBox.appendChild(h("p", { class: "demo-sub", text: "스캔 기록" }));
			logBox.appendChild(table(["시각", "방법", "찍힌 값", "결과"], log.slice(0, 8)));
			panes.forEach(function (p, pi) { p.hidden = pi !== 2; });
			root.querySelectorAll(".demo-tab").forEach(function (t, ti) { t.setAttribute("aria-selected", ti === 2 ? "true" : "false"); });
		}
		scanInput.addEventListener("keydown", function (e) {
			if (e.key === "Enter" && scanInput.value.trim()) { doScan(scanInput.value, "스캔 칸"); scanInput.value = ""; e.preventDefault(); }
		});
		sample.addEventListener("click", function () { scanInput.value = "ㅓㅑㅎ-0001"; scanInput.focus(); });
	}

	// ---------- 배포 도우미 ----------
	function deployDemo(root) {
		var SERVERS = [
			{ corp: "법인 A", srv: "1번", job: "MES" }, { corp: "법인 A", srv: "2번", job: "MES" },
			{ corp: "법인 B", srv: "1번", job: "MES" }, { corp: "법인 B", srv: "2번", job: "MES" },
			{ corp: "법인 C", srv: "1번", job: "MES" }
		];
		var st;
		function fresh() {
			st = { checked: false, checkedAt: 0, rows: SERVERS.map(function (s, i) {
				return { s: s, pick: true, verdict: null, others: [0, 2, 1, 3, 0][i], java: i === 2 || i === 3, state: "idle", msg: "", busy: i === 4 };
			}) };
		}
		fresh();
		root.appendChild(h("p", { class: "demo-note" }, ["실제 프로그램을 줄인 체험판입니다. 서버·커밋은 모두 가짜이며 ", h("b", { text: "실제 Jenkins에 연결하지 않습니다." })]));
		var checkBtn = h("button", { type: "button", class: "demo-btn", text: "점검하기" });
		var deployBtn = h("button", { type: "button", class: "demo-btn", text: "배포", disabled: true });
		var chips = h("div", { class: "demo-chips" });
		root.appendChild(h("div", { class: "demo-bar" }, [checkBtn, deployBtn,
			h("button", { type: "button", class: "demo-btn demo-btn-ghost demo-reset", text: "처음 상태로", onclick: function () { fresh(); draw(); } })]));
		root.appendChild(chips);
		var grid = h("div", { class: "demo-table-wrap" });
		root.appendChild(grid);
		var dlg = h("div", { class: "demo-confirm", hidden: true });
		root.appendChild(dlg);
		var logBox = h("div", { class: "demo-out" });
		root.appendChild(logBox);

		function draw() {
			clear(grid);
			var t = h("table", { class: "demo-table is-sans" });
			t.appendChild(h("thead", null, [h("tr", null, ["배포", "법인", "서버", "job", "점검", "다른 사람 커밋", "Java 변경", "진행"].map(function (x) { return h("th", { text: x }); }))]));
			var tb = h("tbody");
			st.rows.forEach(function (r) {
				var cb = h("input", { type: "checkbox", "aria-label": r.s.corp + " " + r.s.srv + " 배포" });
				cb.checked = r.pick; cb.disabled = !st.checked || r.verdict === "ng";
				cb.addEventListener("change", function () { r.pick = cb.checked; drawChips(); });
				var v = !r.verdict ? h("span", { class: "muted", text: "-" }) : r.verdict === "ok" ? badge("ok", "가능") : r.verdict === "warn" ? badge("warn", "확인") : badge("ng", "불가");
				var prog = r.state === "idle" ? h("span", { class: "muted", text: "-" }) : r.state === "wait" ? badge("idle", "대기") : r.state === "run" ? badge("run", r.msg || "진행 중") : r.state === "ok" ? badge("ok", "끝 · 응답 확인") : badge("ng", r.msg);
				tb.appendChild(h("tr", null, [h("td", null, [cb]), h("td", { text: r.s.corp }), h("td", { text: r.s.srv }), h("td", { text: r.s.job }), h("td", null, [v, r.verdict === "ng" ? h("div", { class: "demo-step-msg", text: "Jenkins 실행기 부족" }) : null]),
					h("td", { text: st.checked ? String(r.others) : "-" }), h("td", { text: st.checked ? (r.java ? "있음 (재시작)" : "없음") : "-" }), h("td", null, [prog])]));
			});
			t.appendChild(tb); grid.appendChild(t);
			drawChips();
		}
		function drawChips() {
			clear(chips);
			if (!st.checked) { chips.appendChild(badge("idle", "점검 전 — 점검은 조회(GET)만 합니다")); deployBtn.disabled = true; return; }
			var c = { ok: 0, warn: 0, ng: 0 };
			st.rows.forEach(function (r) { c[r.verdict]++; });
			var picked = st.rows.filter(function (r) { return r.pick && r.verdict !== "ng"; });
			var others = picked.reduce(function (a, r) { return a + r.others; }, 0);
			var left = Math.max(0, 15 * 60 - Math.round((Date.now() - st.checkedAt) / 1000));
			[badge("ok", "가능 " + c.ok), badge("warn", "확인 " + c.warn), badge("ng", "불가 " + c.ng), badge("idle", "예상 " + picked.length * 3 + "분"), badge(others ? "warn" : "ok", "다른 사람 커밋 " + others), badge(picked.some(function (r) { return r.java; }) ? "warn" : "ok", "Java 변경 " + (picked.some(function (r) { return r.java; }) ? "있음" : "없음")), badge("idle", "점검 유효 " + Math.floor(left / 60) + "분")].forEach(function (b) { chips.appendChild(b); });
			deployBtn.disabled = picked.length === 0 || !!st.running;
		}
		checkBtn.addEventListener("click", function () {
			checkBtn.disabled = true;
			st.rows.forEach(function (r) { r.verdict = null; r.state = "idle"; });
			draw();
			clear(logBox); logBox.appendChild(h("p", null, [badge("run", "서버별로 동시에 조회하는 중…")]));
			wait(900).then(function () {
				st.rows.forEach(function (r) { r.verdict = r.busy ? "ng" : (r.others || r.java) ? "warn" : "ok"; r.pick = !r.busy; });
				st.checked = true; st.checkedAt = Date.now(); checkBtn.disabled = false;
				clear(logBox); logBox.appendChild(h("p", { class: "demo-small muted", text: "「확인」은 다른 사람 커밋이나 Java 변경이 같이 나가는 줄입니다. 불가 줄은 고를 수 없습니다." }));
				draw();
			});
		});
		deployBtn.addEventListener("click", function () {
			var picked = st.rows.filter(function (r) { return r.pick && r.verdict !== "ng"; });
			clear(dlg); dlg.hidden = false;
			var corps = {};
			picked.forEach(function (r) { (corps[r.s.corp] = corps[r.s.corp] || []).push(r.s.srv); });
			var dbChk = h("input", { type: "checkbox" });
			var typed = h("input", { class: "demo-input", placeholder: "DEPLOY", spellcheck: "false", autocomplete: "off", "aria-label": "DEPLOY 입력" });
			var go = h("button", { type: "button", class: "demo-btn", text: "배포 시작", disabled: true });
			function sync() { go.disabled = !(dbChk.checked && typed.value === "DEPLOY"); }
			dbChk.addEventListener("change", sync); typed.addEventListener("input", sync);
			dlg.appendChild(h("h3", { text: "배포 확인" }));
			dlg.appendChild(h("ol", { class: "demo-small" }, Object.keys(corps).map(function (c) { return h("li", { text: c + " : " + corps[c].join(" → ") + " (1번이 끝나고 응답이 돌아와야 2번 시작)" }); })));
			var skipped = st.rows.filter(function (r) { return !(r.pick && r.verdict !== "ng"); });
			if (skipped.length) { dlg.appendChild(h("p", { class: "demo-small" }, [badge("warn", "빠지는 서버"), " " + skipped.map(function (r) { return r.s.corp + " " + r.s.srv; }).join(", ")])); }
			dlg.appendChild(h("label", { class: "demo-check" }, [dbChk, " 운영 DB 변경을 먼저 반영했습니다"]));
			dlg.appendChild(field("확인 문구", typed, "DEPLOY 를 정확히 입력해야 시작합니다"));
			dlg.appendChild(h("div", { class: "demo-bar" }, [go, h("button", { type: "button", class: "demo-btn demo-btn-ghost", text: "취소", onclick: function () { dlg.hidden = true; } })]));
			go.addEventListener("click", function () { dlg.hidden = true; run(picked); });
			typed.focus();
		});
		function run(picked) {
			st.running = true; deployBtn.disabled = true; checkBtn.disabled = true;
			picked.forEach(function (r) { r.state = "wait"; });
			draw();
			var byCorp = {};
			picked.forEach(function (r) { (byCorp[r.s.corp] = byCorp[r.s.corp] || []).push(r); });
			var t0 = Date.now();
			Promise.all(Object.keys(byCorp).map(function (corp) {
				return byCorp[corp].reduce(function (p, r) {
					return p.then(function () {
						r.state = "run"; r.msg = "빌드 중"; draw();
						return wait(900).then(function () { r.msg = r.java ? "서버 재시작" : "반영 중"; draw(); return wait(r.java ? 1100 : 600); })
							.then(function () { r.msg = "응답 확인"; draw(); return wait(500); })
							.then(function () { r.state = "ok"; draw(); });
					});
				}, Promise.resolve());
			})).then(function () {
				checkBtn.disabled = false;
				st.running = false;
				st.checked = false;
				clear(logBox);
				logBox.appendChild(h("div", { class: "demo-verdict" }, [badge("ok", "배포 끝"), h("span", { text: picked.length + "개 서버 · " + ((Date.now() - t0) / 1000).toFixed(1) + "초 · 다시 배포하려면 다시 점검해야 합니다" })]));
				draw();
			});
		}
		draw();
	}

	var DEMOS = { "tc-simulator": tcDemo, "field-label-test": labelDemo, "deploy-helper": deployDemo };
	function init() {
		document.querySelectorAll("[data-demo]").forEach(function (el) {
			if (el.getAttribute("data-demo-ready")) { return; }
			var fn = DEMOS[el.getAttribute("data-demo")];
			if (!fn) { return; }
			el.setAttribute("data-demo-ready", "1");
			clear(el);
			fn(el);
		});
	}
	init();
	if (window.Blazor && typeof window.Blazor.addEventListener === "function") {
		window.Blazor.addEventListener("enhancedload", init);
	}
})();
