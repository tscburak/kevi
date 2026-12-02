const viewNames = {
  overview: "Genel bakış",
  backlog: "Board",
  roadmap: "Yol haritası",
  timeline: "Gantt",
  milestones: "Kilometre taşları",
  decisions: "Kararlar",
};

const statusNames = {
  open: "Açık",
  in_progress: "Sürüyor",
  blocked: "Bloke",
  deferred: "Ertelendi",
  closed: "Kapandı",
  pinned: "Sabitlendi",
  hooked: "Beklemede",
};

const typeNames = {
  bug: "Hata",
  feature: "Özellik",
  task: "Görev",
  story: "Story",
  epic: "Epic",
  chore: "Bakım",
  milestone: "Kilometre taşı",
  decision: "Karar",
  spike: "Araştırma",
};

const sampleWorkspace = {
  context: { project_id: "example-project", database: "example-workspace" },
  issues: [
    {
      id: "bd-demo-a1",
      title: "Yeni çalışma alanı kurulum süresini azalt",
      issue_type: "epic",
      status: "in_progress",
      priority: 1,
      assignee: "Mina",
      estimated_minutes: 720,
      dependency_count: 0,
      dependent_count: 2,
      metadata: {
        kevi: {
          roadmap_window: "now",
          kind: "outcome",
          plan: { start: "2026-12-03", end: "2026-12-12" },
          priority: { framework: "RICE", reach: 80, impact: 2, confidence: 75, effort: 5, score: 24 },
        },
      },
    },
    {
      id: "bd-demo-a2",
      title: "Destek ekibiyle ilk kullanım akışını haritala",
      issue_type: "story",
      status: "closed",
      priority: 2,
      assignee: "Mina",
      estimated_minutes: 180,
      parent: "bd-demo-a1",
      dependency_count: 0,
      dependent_count: 1,
      metadata: { kevi: { roadmap_window: "now", plan: { start: "2026-12-03", end: "2026-12-04" } } },
    },
    {
      id: "bd-demo-a3",
      title: "Kurulum kontrol listesini yönlendirmeli adımlarla değiştir",
      issue_type: "story",
      status: "in_progress",
      priority: 1,
      assignee: "Eli",
      estimated_minutes: 360,
      parent: "bd-demo-b1",
      dependency_count: 1,
      dependent_count: 1,
      acceptance_criteria: "Yeni kullanıcı destek müdahalesi olmadan kullanıma hazır çalışma alanına ulaşır.",
      metadata: { kevi: { roadmap_window: "now", plan: { start: "2026-12-05", end: "2026-12-10" } } },
    },
    {
      id: "bd-demo-a4",
      title: "İlk kullanım değişikliğini üç ekiple doğrula",
      issue_type: "task",
      status: "open",
      priority: 2,
      assignee: "",
      estimated_minutes: 240,
      parent: "bd-demo-b1",
      is_blocked: true,
      dependency_count: 1,
      dependent_count: 0,
      metadata: { kevi: { roadmap_window: "next" } },
    },
    {
      id: "bd-demo-b1",
      title: "Çalışma alanı kurulumu tamamlandı",
      issue_type: "milestone",
      status: "open",
      priority: 1,
      assignee: "Mina",
      parent: "bd-demo-a1",
      dependency_count: 0,
      dependent_count: 1,
      metadata: {
        kevi: {
          roadmap_window: "now",
          kind: "milestone",
          plan: { start: "2026-12-03", end: "2026-12-12" },
        },
      },
    },
    {
      id: "bd-demo-c1",
      title: "İçe aktarılan proje şablonlarının sınırını seç",
      issue_type: "decision",
      status: "open",
      priority: 2,
      assignee: "Noah",
      dependency_count: 0,
      dependent_count: 1,
      metadata: { kevi: { roadmap_window: "next", risk: "Ürün ve mühendislik değerlendirmesi gerekli" } },
    },
    {
      id: "bd-demo-c2",
      title: "Kataloğu büyütmeden önce şablon tekrar kullanımını ölç",
      issue_type: "spike",
      status: "blocked",
      priority: 3,
      assignee: "Noah",
      dependency_count: 1,
      dependent_count: 0,
      metadata: { kevi: { roadmap_window: "later" } },
    },
  ],
  dependencies: [
    { issue_id: "bd-demo-a3", depends_on_id: "bd-demo-a2", type: "blocks" },
    { issue_id: "bd-demo-a4", depends_on_id: "bd-demo-a3", type: "blocks" },
    { issue_id: "bd-demo-c2", depends_on_id: "bd-demo-c1", type: "blocks" },
  ],
};

const state = {
  view: new URLSearchParams(location.search).get("view") || "overview",
  boardMode: new URLSearchParams(location.search).get("layout") || "board",
  search: new URLSearchParams(location.search).get("q") || "",
  statusFilter: ["active", "all", "closed", "blocked"].includes(new URLSearchParams(location.search).get("status"))
    ? new URLSearchParams(location.search).get("status")
    : "active",
  priorityFilter: ["all", "0", "1", "2", "3", "4"].includes(new URLSearchParams(location.search).get("priority"))
    ? new URLSearchParams(location.search).get("priority")
    : "all",
  issues: [],
  dependencies: [],
  context: null,
  connected: false,
  sample: new URLSearchParams(location.search).get("sample") === "1",
  loading: true,
  loadError: "",
  boardMessage: "",
  detailIssue: null,
  draggedIssueId: null,
  dragHandled: false,
};

const page = document.querySelector("#page-content");
const liveMessage = document.querySelector("#live-message");
const issueDialog = document.querySelector("#issue-dialog");
const detailDialog = document.querySelector("#detail-dialog");
const detailContent = document.querySelector("#detail-content");
const issueForm = document.querySelector("#issue-form");
const safe = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}[char]));
const keviMeta = (issue) => issue?.metadata?.kevi || {};
const priorityName = (value) => `P${Number.isInteger(value) ? value : 2}`;
const isDone = (issue) => Boolean(issue.closed_at) || issue.status === "closed";
const priorityScore = (issue) => keviMeta(issue).priority?.score;
const setLiveMessage = (message) => { liveMessage.textContent = message; };

async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      accept: "application/json",
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || body.error || `Beads API yanıtı: ${response.status}.`);
  return body;
}

async function loadWorkspace() {
  state.loading = true;
  state.loadError = "";
  updateConnection("Beads'e bağlanıyor", "loading");
  render();

  if (state.sample) {
    state.context = sampleWorkspace.context;
    state.issues = sampleWorkspace.issues;
    state.dependencies = sampleWorkspace.dependencies;
    state.connected = true;
    state.loading = false;
    updateConnection("Örnek veri", "connected");
    render();
    return;
  }

  try {
    const status = await api("/status");
    if (!status.connected) {
      state.connected = false;
      state.context = null;
      state.issues = [];
      state.dependencies = [];
      state.loadError = status.error || "bd serve başlatıp Kevi'yi bu adrese yönlendir.";
      state.loading = false;
      updateConnection("Bağlı değil", "error");
      render();
      return;
    }
    state.context = status.context;
    state.connected = true;
    const allIssues = [];
    let cursor = "";
    let pages = 0;
    do {
      const params = new URLSearchParams({
        all: "true",
        include_gates: "true",
        limit: "200",
        sort: "priority",
      });
      if (cursor) params.set("cursor", cursor);
      const result = await api(`/v0/beads/issues?${params}`);
      allIssues.push(...(result.items || []));
      cursor = result.has_more ? result.next_cursor || "" : "";
      pages += 1;
    } while (cursor && pages < 10);
    state.issues = allIssues;
    state.dependencies = await loadDependencies(allIssues.map((issue) => issue.id));
    state.loading = false;
    updateConnection("Beads'e bağlı", "connected");
    render();
  } catch (error) {
    state.connected = false;
    state.context = null;
    state.issues = [];
    state.dependencies = [];
    state.loadError = error.message;
    state.loading = false;
    updateConnection("Bağlantı hatası", "error");
    render();
  }
}

async function loadDependencies(ids) {
  const edges = [];
  for (let index = 0; index < ids.length; index += 100) {
    const params = new URLSearchParams();
    ids.slice(index, index + 100).forEach((id) => params.append("issue_id", id));
    const result = await api(`/v0/beads/dependencies?${params}`);
    edges.push(...(result.items || []));
  }
  return edges;
}

function updateConnection(label, mode) {
  const stateNode = document.querySelector("#connection-state");
  stateNode.dataset.state = mode;
  document.querySelector("#connection-label").textContent = label;
}

function visibleIssues({ includeClosed = false } = {}) {
  const needle = state.search.trim().toLowerCase();
  return state.issues.filter((issue) => {
    const status = String(issue.status || "open");
    if (!includeClosed && state.statusFilter === "active" && isDone(issue)) return false;
    if (!includeClosed && state.statusFilter === "closed" && !isDone(issue)) return false;
    if (!includeClosed && state.statusFilter === "blocked" && !(issue.is_blocked || status === "blocked")) return false;
    if (state.priorityFilter !== "all" && Number(issue.priority) !== Number(state.priorityFilter)) return false;
    if (!needle) return true;
    return [issue.id, issue.title, issue.issue_type, issue.assignee]
      .some((value) => String(value || "").toLowerCase().includes(needle));
  });
}

function updateWorkspaceName() {
  const name = state.sample
    ? "Örnek çalışma alanı"
    : state.context?.database || state.context?.project_id || "Beads çalışma alanı";
  document.querySelector("#workspace-name").textContent = name;
  document.querySelector("#workspace-id").textContent = state.sample
    ? "Örnek veri"
    : state.context?.project_id || "Yerel proje";
}

function render() {
  updateWorkspaceName();
  document.querySelector("#global-search").value = state.search;
  document.querySelector("#add-work").disabled = !state.connected || state.sample;
  state.boardMode = ["board", "list"].includes(state.boardMode) ? state.boardMode : "board";
  const view = Object.hasOwn(viewNames, state.view) ? state.view : "overview";
  state.view = view;
  document.querySelector("#view-label").textContent = viewNames[view];
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.setAttribute("aria-current", button.dataset.view === view ? "page" : "false");
  });

  if (state.loading) {
    page.innerHTML = `<div class="loading-lines" aria-label="Çalışma alanı yükleniyor"><span></span><span></span><span></span></div>`;
    return;
  }
  if (!state.connected) {
    renderConnectionState();
    return;
  }

  const issues = visibleIssues({
    includeClosed: view === "timeline" || (view === "backlog" && state.boardMode === "board"),
  });
  const sampleTag = state.sample ? `<span class="sample-badge">Örnek veri</span>` : "";
  const content = {
    overview: () => renderOverview(issues, sampleTag),
    backlog: () => renderBacklog(issues, sampleTag),
    roadmap: () => renderRoadmap(issues, sampleTag),
    timeline: () => renderTimeline(issues, sampleTag),
    milestones: () => renderMilestones(issues, sampleTag),
    decisions: () => renderDecisions(issues, sampleTag),
  }[view]();
  page.innerHTML = content;
  bindRenderedControls();
}

function renderConnectionState() {
  page.innerHTML = `
    <header class="page-heading">
      <div class="page-heading-copy">
        <h1>Beads çalışma alanına bağlan</h1>
        <p>Kevi, Beads üzerinden okur ve planlar. Issue grafiği ana kayıt olarak kalır.</p>
      </div>
      <a class="button button-secondary" href="?sample=1&view=overview">Örnek veriyi önizle</a>
    </header>
    <section class="empty-state" aria-labelledby="connect-title">
      <h2 id="connect-title">Yerel Beads API'sini başlat</h2>
      <p>${safe(state.loadError || "Kevi henüz bir çalışma alanına bağlanmadı.")} Projende API'yi başlat, ardından adresi tanımlayıp Kevi'yi yeniden çalıştır.</p>
      <pre class="setup-command"><code>bd serve --addr 127.0.0.1:7777
$env:KEVI_BEADS_URL = "http://127.0.0.1:7777"
npm start</code></pre>
      <p>API kimlik doğrulaması için Kevi sunucusunda <code>KEVI_BEADS_TOKEN</code> ayarla. Kevi yalnızca yerel makinede dinler.</p>
      <button class="button button-secondary" type="button" data-action="retry">Bağlantıyı yeniden denetle</button>
    </section>
    <p class="notice"><code>bd serve</code> üzerinden yapılan yazmalar CLI hook'larını çalıştırmaz. Çalışma alanın hook'lara bağlıysa bunu dikkate al.</p>`;
  bindRenderedControls();
}

function pageHeader(title, description, actions = "") {
  return `
    <header class="page-heading">
      <div class="page-heading-copy">
        <h1>${safe(title)}</h1>
        <p>${safe(description)}</p>
      </div>
      <div class="page-heading-actions">${actions}</div>
    </header>`;
}

function issueLink(issue, className = "work-link") {
  return `<button class="${className}" type="button" data-open-issue="${safe(issue.id)}">${safe(issue.title)}</button>`;
}

function statusChip(issue) {
  const status = issue.status || "open";
  return `<span class="status-chip" data-status="${safe(status)}">${safe(statusNames[status] || status.replaceAll("_", " "))}</span>`;
}

function typeChip(issue) {
  const type = issue.issue_type || "task";
  return `<span class="type-chip">${safe(typeNames[type] || type)}</span>`;
}

function priorityChip(issue) {
  return `<span class="priority-chip" data-priority="${Number(issue.priority ?? 2)}">${priorityName(issue.priority)}</span>`;
}

function scoreChip(issue) {
  const score = priorityScore(issue);
  return Number.isFinite(Number(score)) ? `<span class="score-chip">${safe(keviMeta(issue).priority.framework || "score")} ${safe(score)}</span>` : "";
}

function workMeta(issue) {
  const plan = keviMeta(issue).plan || {};
  const date = plan.start || issue.due_at;
  return `<div class="work-subline">
    <span class="issue-id">${safe(issue.id)}</span>
    ${typeChip(issue)}
    ${date ? `<time class="date-label" datetime="${safe(date)}">${safe(formatDate(date))}</time>` : ""}
  </div>`;
}

function renderOverview(issues, sampleTag) {
  const active = issues.filter((issue) => !isDone(issue));
  const blocked = active.filter((issue) => issue.is_blocked || issue.status === "blocked");
  const milestones = issues.filter((issue) => issue.issue_type === "milestone");
  const nextWork = active
    .filter((issue) => issue.status === "open" && !issue.is_blocked)
    .sort((a, b) => Number(a.priority ?? 2) - Number(b.priority ?? 2))
    .slice(0, 5);
  const attention = blocked.slice(0, 4);
  return `
    ${pageHeader("Genel bakış", "Sıradaki işleri, bekleyenleri ve hedeflere giden yolu gör.", `${sampleTag}<button class="button button-primary" type="button" data-action="add" ${state.sample ? "disabled" : ""}>İş ekle</button>`)}
    <div class="dashboard-grid">
      <section class="panel">
        <div class="panel-heading">
          <h2>Başlamaya hazır</h2>
          <a href="?view=backlog" data-navigate="backlog">Board'u aç</a>
        </div>
        ${nextWork.length ? `<div class="focus-list">${nextWork.map((issue) => `
          <div class="focus-row">
            <div>${issueLink(issue)}${workMeta(issue)}</div>
            <div class="inline-actions">${priorityChip(issue)}${scoreChip(issue)}</div>
          </div>`).join("")}</div>` : `<div class="empty-inline">Bu görünümde blokersiz açık iş yok.</div>`}
      </section>
      <section class="panel">
        <div class="panel-heading">
          <h2>İncelenmesi gerekenler</h2>
          <a href="?view=backlog&status=blocked" data-navigate="backlog">İşleri incele</a>
        </div>
        ${attention.length ? `<div class="compact-list">${attention.map((issue) => `
          <div class="compact-row">
            <div>${issueLink(issue)}<div class="work-subline"><span class="issue-id">${safe(issue.id)}</span><span>${safe(issue.assignee || "Atanmamış")}</span></div></div>
            ${statusChip(issue)}
          </div>`).join("")}</div>` : `<div class="empty-inline">Bu görünümde bloke iş yok.</div>`}
      </section>
      <section class="panel panel-wide">
        <div class="panel-heading">
          <h2>Kilometre taşı ilerlemesi</h2>
          <a href="?view=milestones" data-navigate="milestones">Tüm kilometre taşları</a>
        </div>
        ${milestones.length ? `<div class="compact-list">${milestones.slice(0, 4).map((milestone) => milestoneRow(milestone, issues)).join("")}</div>` : `<div class="empty-inline">Henüz kilometre taşı yok. Teslimat noktasını görünür kılmak için ekle.</div>`}
      </section>
    </div>
    ${state.sample ? `<p class="notice">Bu çalışma alanında örnek issue'lar var. Proje verini görmek için Beads API'sine bağlan.</p>` : ""}
    <div class="overview-foot">
      <span>${active.length} aktif iş</span>
      <span>Yüklenen aralıkta ${issues.length} issue</span>
      <span>${state.context?.bd_version ? `Beads ${safe(state.context.bd_version)}` : "Yerel Beads çalışma alanı"}</span>
    </div>`;
}

function renderBacklog(issues, sampleTag) {
  const rows = issues.length ? issues.map((issue) => `
    <tr>
      <td class="title-cell">${issueLink(issue)}<div class="work-subline"><span class="issue-id">${safe(issue.id)}</span></div></td>
      <td>${typeChip(issue)}</td>
      <td>${priorityChip(issue)}${scoreChip(issue)}</td>
      <td>${statusChip(issue)}</td>
      <td>${safe(issue.assignee || "Atanmamış")}</td>
      <td>${issue.estimated_minutes ? `<span class="estimate">${safe(formatEstimate(issue.estimated_minutes))}</span>` : `<span class="muted-line">Yok</span>`}</td>
    </tr>`).join("") : `<tr><td class="table-empty" colspan="6">Bu filtrelerle eşleşen iş yok.</td></tr>`;
  const columns = [
    ["open", "Açık"],
    ["in_progress", "Sürüyor"],
    ["blocked", "Bloke"],
    ["closed", "Tamamlandı"],
  ];
  const board = `
    <div class="board-columns" aria-label="Kanban board">
      ${columns.map(([key, title]) => {
        const cards = issues.filter((issue) => boardColumn(issue) === key);
        const dropTarget = key === "blocked" ? "" : `data-drop-status="${key}"`;
        return `<section class="board-column" ${dropTarget} aria-label="${title}" tabindex="${key === "blocked" ? "-1" : "0"}">
          <header class="board-column-heading"><h2>${title}</h2><span class="board-count">${cards.length}</span></header>
          <div class="board-cards">
            ${cards.length ? cards.map((issue) => boardCard(issue)).join("") : `<p class="board-empty">Burada iş yok.</p>`}
          </div>
        </section>`;
      }).join("")}
    </div>`;
  const list = `
    <div class="toolbar">
      <div class="toolbar-group">
        <div class="segmented" aria-label="Durum filtresi">
          ${["active", "all", "blocked", "closed"].map((item) => `<button class="segment-button" type="button" data-status-filter="${item}" aria-pressed="${state.statusFilter === item}">${item === "active" ? "Aktif" : item === "all" ? "Tüm işler" : item === "blocked" ? "Bloke" : "Kapalı"}</button>`).join("")}
        </div>
        <label>
          <span class="sr-only">Önceliğe göre filtrele</span>
          <select class="select-control" id="priority-filter">
            <option value="all">Tüm öncelikler</option>
            ${[0, 1, 2, 3, 4].map((priority) => `<option value="${priority}" ${state.priorityFilter === String(priority) ? "selected" : ""}>P${priority}</option>`).join("")}
          </select>
        </label>
      </div>
      <span class="muted-line">${issues.length} gösteriliyor</span>
    </div>
    <div class="table-wrap">
      <table class="work-table">
        <thead><tr><th scope="col">İş</th><th scope="col">Tür</th><th scope="col">Öncelik / skor</th><th scope="col">Durum</th><th scope="col">Sorumlu</th><th scope="col">Tahmin</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>`;
  return `
    ${pageHeader("Board", "İşleri durumlarına göre taşı; bağımlılıklar ve Beads kayıtları korunur.", `${sampleTag}<button class="button button-primary" type="button" data-action="add" ${state.sample ? "disabled" : ""}>İş ekle</button>`)}
    <div class="toolbar">
      <div class="toolbar-group">
        <div class="segmented" aria-label="Görünüm">
          <button class="segment-button" type="button" data-board-mode="board" aria-pressed="${state.boardMode === "board"}">Kanban</button>
          <button class="segment-button" type="button" data-board-mode="list" aria-pressed="${state.boardMode === "list"}">Liste</button>
        </div>
        <label>
          <span class="sr-only">Önceliğe göre filtrele</span>
          <select class="select-control" id="priority-filter">
            <option value="all">Tüm öncelikler</option>
            ${[0, 1, 2, 3, 4].map((priority) => `<option value="${priority}" ${state.priorityFilter === String(priority) ? "selected" : ""}>P${priority}</option>`).join("")}
          </select>
        </label>
        ${state.boardMode === "list" ? `<div class="segmented" aria-label="Durum filtresi">
          ${["active", "all", "blocked", "closed"].map((item) => `<button class="segment-button" type="button" data-status-filter="${item}" aria-pressed="${state.statusFilter === item}">${item === "active" ? "Aktif" : item === "all" ? "Tüm işler" : item === "blocked" ? "Bloke" : "Kapalı"}</button>`).join("")}
        </div>` : ""}
      </div>
    </div>
    ${state.boardMessage ? `<p class="notice" role="status">${safe(state.boardMessage)}</p>` : ""}
    ${state.boardMode === "board" ? board : list}
    ${!state.sample && state.issues.length >= 2000 ? `<p class="notice">İlk 2.000 issue gösteriliyor. Çalışma alanını daralt veya filtre kullan.</p>` : ""}
    ${state.sample ? `<p class="notice">Örnek veri. Kart taşıma denemeleri yalnızca bu oturumda kalır; RICE skorları bağlı çalışma alanlarında <code>kevi</code> metadata anahtarında saklanır.</p>` : ""}`;
}

function boardColumn(issue) {
  if (isDone(issue)) return "closed";
  if (issue.is_blocked || issue.status === "blocked") return "blocked";
  return issue.status === "in_progress" ? "in_progress" : "open";
}

function boardCard(issue) {
  const blocked = boardColumn(issue) === "blocked";
  const deferred = issue.status === "deferred";
  return `<article class="board-card" ${blocked ? 'aria-disabled="true"' : ""}>
    <div class="board-card-top">${priorityChip(issue)}${scoreChip(issue)}${blocked ? `<span class="status-chip" data-status="blocked">Bloke</span>` : deferred ? statusChip(issue) : ""}</div>
    <button class="work-link board-drag-handle" type="button" data-open-issue="${safe(issue.id)}" data-board-issue="${safe(issue.id)}" draggable="${!blocked}" aria-label="${safe(`${issue.title}. ${blocked ? "Bloke, bağımlılıkları çöz." : "Sürükleyerek board durumunu değiştir."}`)}">${safe(issue.title)}</button>
    <div class="board-card-meta"><span class="issue-id">${safe(issue.id)}</span>${typeChip(issue)}</div>
    <div class="board-card-footer"><span>${safe(issue.assignee || "Atanmamış")}</span>${issue.estimated_minutes ? `<span class="estimate">${safe(formatEstimate(issue.estimated_minutes))}</span>` : ""}</div>
    ${blocked ? `<p class="blocked-note">Bloker kapanana kadar taşınamaz.</p>` : ""}
  </article>`;
}

function renderRoadmap(issues, sampleTag) {
  const windows = [
    ["now", "Şimdi"],
    ["next", "Sırada"],
    ["later", "Daha sonra"],
    ["unplanned", "Planlanmamış"],
  ];
  const eligible = issues.filter((issue) => !isDone(issue));
  return `
    ${pageHeader("Yol haritası", "Girişimleri sabit özellik taahhütlerine değil, sonuçlara ve zaman ufkuna göre grupla.", sampleTag)}
    <div class="roadmap-columns">
      ${windows.map(([key, title]) => {
        const items = eligible.filter((issue) => {
          const value = keviMeta(issue).roadmap_window;
          return key === "unplanned" ? !value : value === key;
        });
        return `<section class="roadmap-column">
          <div class="roadmap-column-heading"><h2>${title}</h2><span class="roadmap-count">${items.length}</span></div>
          ${items.length ? items.map((issue) => `
            <div class="roadmap-item">
              ${issueLink(issue)}
              <div class="work-subline">${priorityChip(issue)}${typeChip(issue)}</div>
              ${keviMeta(issue).outcome ? `<p class="muted-line">${safe(keviMeta(issue).outcome)}</p>` : ""}
            </div>`).join("") : `<div class="empty-inline">Burada henüz planlanmış iş yok.</div>`}
        </section>`;
      }).join("")}
    </div>
    <p class="notice">Yol haritası pencereleri ve sonuç notları <code>metadata.kevi</code> içinde tutulur. Beads şemasına yeni alan eklenmez.</p>`;
}

function renderTimeline(issues, sampleTag) {
  const scheduled = issues.filter((issue) => {
    const plan = keviMeta(issue).plan || {};
    return plan.start && plan.end;
  });
  const unscheduled = issues.filter((issue) => !isDone(issue) && !scheduled.includes(issue));
  if (!scheduled.length) {
    return `${pageHeader("Gantt", "Planlanan tarihleri, bağımlılık sırasını ve tahminleri birlikte gör.", sampleTag)}
      <section class="empty-state">
        <h2>Henüz takvime alınmış iş yok</h2>
        <p>İşi Gantt görünümüne yerleştirmek için planlanan başlangıç ve bitiş tarihlerini gir. Beads son tarihi, Kevi plan tarihinden ayrı kalır.</p>
        <a class="button button-secondary" href="?view=backlog" data-navigate="backlog">Board'u incele</a>
      </section>`;
  }
  const starts = scheduled.map((issue) => dateValue(keviMeta(issue).plan.start));
  const ends = scheduled.map((issue) => dateValue(keviMeta(issue).plan.end));
  const minDate = Math.min(...starts);
  const maxDate = Math.max(...ends);
  const dayCount = Math.max(7, Math.ceil((maxDate - minDate) / 86_400_000) + 1);
  const positions = new Map(scheduled.map((issue, index) => {
    const start = dateValue(keviMeta(issue).plan.start);
    const end = dateValue(keviMeta(issue).plan.end);
    return [issue.id, {
      index,
      start: Math.max(0, Math.floor((start - minDate) / 86_400_000)),
      end: Math.min(dayCount, Math.ceil((end - minDate) / 86_400_000) + 1),
    }];
  }));
  const dependencyPaths = state.dependencies
    .filter((edge) => ["blocks", "waits-for", "conditional-blocks"].includes(edge.type))
    .map((edge) => {
      const dependent = positions.get(edge.issue_id);
      const blocker = positions.get(edge.depends_on_id);
      if (!dependent || !blocker || edge.issue_id === edge.depends_on_id) return "";
      const fromX = Math.max(0, Math.min(dayCount, blocker.end));
      const toX = Math.max(0, Math.min(dayCount, dependent.start));
      const middleX = (fromX + toX) / 2;
      const blockerY = blocker.index + 0.5;
      const dependentY = dependent.index + 0.5;
      return `<path d="M ${fromX} ${blockerY} H ${middleX} V ${dependentY} H ${toX}"></path>`;
    })
    .filter(Boolean)
    .join("");
  const dependencyLayer = dependencyPaths
    ? `<svg class="dependency-lines" style="--row-count:${scheduled.length}" viewBox="0 0 ${dayCount} ${scheduled.length}" preserveAspectRatio="none" role="img" aria-label="Blocking dependencies between scheduled issues"><defs><marker id="dependency-arrow" markerWidth="3" markerHeight="3" refX="2.5" refY="1.5" orient="auto"><path d="M0 0 L3 1.5 L0 3"></path></marker></defs>${dependencyPaths}</svg>`
    : "";
  const ticks = Array.from({ length: Math.min(8, dayCount) }, (_, index) => {
    const day = Math.round(index * (dayCount - 1) / Math.max(1, Math.min(8, dayCount) - 1));
    return `<span class="timeline-date" style="grid-column:${day + 1} / span 1">${safe(formatShortDate(minDate + day * 86_400_000))}</span>`;
  });
  const gridCells = (count) => Array.from(
    { length: count },
    (_, index) => `<span class="timeline-cell" style="grid-column:${index + 1} / span 1" aria-hidden="true"></span>`,
  ).join("");
  const rows = scheduled.map((issue) => {
    const start = dateValue(keviMeta(issue).plan.start);
    const end = dateValue(keviMeta(issue).plan.end);
    const left = Math.max(0, Math.floor((start - minDate) / 86_400_000));
    const right = Math.min(dayCount, Math.ceil((end - minDate) / 86_400_000) + 1);
    const type = issue.issue_type === "milestone" ? "milestone-bar" : "";
    return `<div class="timeline-row">
      <div class="timeline-name">${issueLink(issue)}<span class="priority-chip" data-priority="${Number(issue.priority ?? 2)}">${priorityName(issue.priority)}</span></div>
      <div class="timeline-track" style="--day-count:${dayCount}">
        ${gridCells(dayCount)}
        <span class="timeline-bar ${type}" data-status="${safe(issue.status || "open")}" style="grid-column:${left + 1} / ${Math.max(left + 2, right)}" title="${safe(issue.title)}"></span>
      </div>
    </div>`;
  }).join("");
  return `
    ${pageHeader("Gantt", "Planlanan tarihler, tahminler ve bağımlılıklar tek görünümde.", sampleTag)}
    <div class="timeline-toolbar">
      <div class="timeline-legend"><span class="legend-key"><span class="legend-swatch"></span>İş</span><span class="legend-key"><span class="legend-swatch milestone"></span>Kilometre taşı</span></div>
      <span class="measured">${safe(formatShortDate(minDate))} ile ${safe(formatShortDate(maxDate))}</span>
    </div>
    <div class="table-wrap" aria-label="Planlanan işlerin Gantt görünümü">
      <div class="timeline">
        <div class="timeline-axis"><span class="timeline-axis-label">İş</span><div class="timeline-dates" style="--day-count:${dayCount}">${ticks.join("")}</div></div>
        ${dependencyLayer}
        ${rows}
      </div>
    </div>
    ${unscheduled.length ? `<section class="unscheduled"><h2>Plan tarihi bekleyenler <span class="measured">${unscheduled.length}</span></h2><div class="compact-list">${unscheduled.slice(0, 8).map((issue) => `<div class="compact-row"><div>${issueLink(issue)}<div class="work-subline"><span class="issue-id">${safe(issue.id)}</span></div></div>${priorityChip(issue)}</div>`).join("")}</div></section>` : ""}
    <p class="notice">Gantt tarihleri Kevi metadata'sıdır. Beads son tarihini veya bağımlılık anlamını değiştirmez.</p>`;
}

function renderMilestones(issues, sampleTag) {
  const milestones = issues.filter((issue) => issue.issue_type === "milestone");
  return `
    ${pageHeader("Kilometre taşları", "Bağlı işlerden teslimat ilerlemesini takip et.", sampleTag)}
    ${milestones.length ? `<div class="milestone-list">${milestones.map((issue) => milestoneRow(issue, issues)).join("")}</div>` : `<section class="empty-state"><h2>Bu çalışma alanında kilometre taşı yok</h2><p>Türü “milestone” olan bir Beads issue oluştur ve temsil ettiği işleri bağla.</p><button class="button button-primary" type="button" data-action="add" data-type="milestone">Kilometre taşı ekle</button></section>`}`;
}

function renderDecisions(issues, sampleTag) {
  const decisions = issues.filter((issue) => issue.issue_type === "decision" || issue.issue_type === "spike");
  return `
    ${pageHeader("Kararlar", "Seçimleri ve belirsizlikleri etkiledikleri işlere bağla.", sampleTag)}
    ${decisions.length ? `<div class="decision-list">${decisions.map((issue) => `
      <div class="decision-row">
        <div>${issueLink(issue)}<div class="work-subline"><span class="issue-id">${safe(issue.id)}</span>${typeChip(issue)}${issue.assignee ? `<span>${safe(issue.assignee)}</span>` : ""}</div></div>
        <div class="inline-actions">${priorityChip(issue)}${statusChip(issue)}</div>
    </div>`).join("")}</div>` : `<section class="empty-state"><h2>Henüz karar veya doğrulama işi yok</h2><p>Seçilen seçenekler için decision, kanıt gerektiren varsayımlar için spike issue kullan.</p></section>`}`;
}

function milestoneRow(milestone, issues) {
  const descendants = issues.filter((issue) => issue.parent === milestone.id || hasParentEdge(issue.id, milestone.id));
  const completed = descendants.filter(isDone).length;
  const percent = descendants.length ? Math.round(completed / descendants.length * 100) : 0;
  const plan = keviMeta(milestone).plan || {};
  const due = plan.end || milestone.due_at;
  return `<div class="milestone-row">
    <div>${issueLink(milestone)}<div class="work-subline"><span class="issue-id">${safe(milestone.id)}</span>${due ? `<time class="date-label" datetime="${safe(due)}">${safe(formatDate(due))}</time>` : `<span>Hedef tarih girilmedi</span>`}</div></div>
    <div>
      <div class="progress-label"><span>${descendants.length ? `${descendants.length} bağlı işten ${completed} tamamlandı` : "Bağlı iş yok"}</span><span class="measured">${percent}%</span></div>
      <div class="progress-track" role="progressbar" aria-label="Kilometre taşında tamamlanan işler" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100"><span class="progress-fill" style="width:${percent}%"></span></div>
    </div>
    ${statusChip(milestone)}
  </div>`;
}

function hasParentEdge(issueId, parentId) {
  return state.dependencies.some((edge) =>
    edge.issue_id === issueId &&
    edge.depends_on_id === parentId &&
    edge.type === "parent-child");
}

function bindRenderedControls() {
  page.querySelectorAll("[data-open-issue]").forEach((button) => button.addEventListener("click", () => openIssue(button.dataset.openIssue)));
  page.querySelectorAll("[data-view], [data-navigate]").forEach((button) => button.addEventListener("click", (event) => {
    event.preventDefault();
    navigate(button.dataset.view || button.dataset.navigate);
  }));
  page.querySelectorAll("[data-status-filter]").forEach((button) => button.addEventListener("click", () => {
    state.statusFilter = button.dataset.statusFilter;
    syncFilterUrl();
    render();
  }));
  page.querySelectorAll("[data-board-mode]").forEach((button) => button.addEventListener("click", () => {
    state.boardMode = button.dataset.boardMode;
    syncFilterUrl();
    render();
  }));
  page.querySelectorAll("[data-board-issue]").forEach((card) => {
    card.addEventListener("dragstart", (event) => {
      if (card.getAttribute("draggable") !== "true") {
        event.preventDefault();
        return;
      }
      state.draggedIssueId = card.dataset.boardIssue;
      state.dragHandled = false;
      event.dataTransfer.setData("text/plain", card.dataset.boardIssue);
      event.dataTransfer.effectAllowed = "move";
      card.closest(".board-card")?.classList.add("is-dragging");
    });
    card.addEventListener("dragend", (event) => {
      card.closest(".board-card")?.classList.remove("is-dragging");
      const dropTarget = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-drop-status]");
      if (!state.dragHandled && state.draggedIssueId && dropTarget) {
        state.dragHandled = true;
        void changeBoardStatus(state.draggedIssueId, dropTarget.dataset.dropStatus);
      }
      state.draggedIssueId = null;
      state.dragHandled = false;
    });
  });
  page.querySelectorAll("[data-drop-status]").forEach((column) => {
    column.addEventListener("dragover", (event) => {
      if (state.sample) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      column.classList.add("is-drop-target");
    });
    column.addEventListener("dragleave", () => column.classList.remove("is-drop-target"));
      column.addEventListener("drop", async (event) => {
        event.preventDefault();
        column.classList.remove("is-drop-target");
        const issueId = event.dataTransfer.getData("text/plain") || state.draggedIssueId;
        state.dragHandled = Boolean(issueId);
        state.draggedIssueId = null;
        if (issueId) await changeBoardStatus(issueId, column.dataset.dropStatus);
      });
  });
  page.querySelector("#priority-filter")?.addEventListener("change", (event) => {
    state.priorityFilter = event.target.value;
    syncFilterUrl();
    render();
  });
  page.querySelector("[data-action='add']")?.addEventListener("click", (event) => openCreateDialog(event.currentTarget.dataset.type));
  page.querySelector("[data-action='retry']")?.addEventListener("click", loadWorkspace);
}

function navigate(view) {
  if (!Object.hasOwn(viewNames, view)) return;
  state.view = view;
  const params = new URLSearchParams(location.search);
  params.set("view", view);
  history.pushState({}, "", `${location.pathname}?${params}`);
  render();
}

function syncFilterUrl() {
  const params = new URLSearchParams(location.search);
  params.set("view", state.view);
  if (state.boardMode !== "board") params.set("layout", state.boardMode);
  else params.delete("layout");
  if (state.search) params.set("q", state.search);
  else params.delete("q");
  if (state.statusFilter !== "active") params.set("status", state.statusFilter);
  else params.delete("status");
  if (state.priorityFilter !== "all") params.set("priority", state.priorityFilter);
  else params.delete("priority");
  history.replaceState({}, "", `${location.pathname}?${params}`);
}

async function changeBoardStatus(issueId, targetStatus) {
  if (!["open", "in_progress", "closed"].includes(targetStatus)) return;
  const issue = state.issues.find((item) => item.id === issueId);
  if (!issue) return;
  if (issue.is_blocked || issue.status === "blocked") {
    state.boardMessage = "Önce bağımlılıkları tamamla; bloke işin durumu board üzerinden değiştirilemez.";
    render();
    return;
  }

  if (state.sample) {
    if (boardColumn(issue) === targetStatus) return;
    const now = new Date().toISOString();
    state.issues = state.issues.map((item) => item.id === issueId
      ? {
          ...item,
          status: targetStatus,
          ...(targetStatus === "closed" ? { closed_at: now } : { closed_at: undefined }),
        }
      : item);
    state.boardMessage = "Örnek board güncellendi. Değişiklikler sunucuya kaydedilmez.";
    render();
    setLiveMessage("Örnek issue durumu güncellendi.");
    return;
  }

  state.boardMessage = "";
  try {
    const fresh = await api(`/v0/beads/issues/${encodeURIComponent(issueId)}`);
    let revision = fresh.revision;
    let currentStatus = fresh.status || "open";
    let changed = false;
    if (isDone(fresh) && targetStatus !== "closed") {
      const reopened = await api(`/v0/beads/issues/${encodeURIComponent(issueId)}:reopen`, {
        method: "POST",
        body: JSON.stringify({ actor: "kevi-ui", reason: "Board'da yeniden açıldı", expected_version: revision }),
      });
      revision = reopened.revision;
      currentStatus = "open";
      changed = true;
    }

    if (targetStatus === "closed" && !isDone(fresh)) {
      await api(`/v0/beads/issues/${encodeURIComponent(issueId)}:close`, {
        method: "POST",
        body: JSON.stringify({ actor: "kevi-ui", reason: "Board'da tamamlandı", expected_version: revision }),
      });
      changed = true;
    } else if (targetStatus !== "closed" && targetStatus !== currentStatus) {
      const patch = { status: targetStatus };
      if (currentStatus === "deferred") patch.defer_until = null;
      await api(`/v0/beads/issues/${encodeURIComponent(issueId)}`, {
        method: "PATCH",
        body: JSON.stringify({ actor: "kevi-ui", expected_version: revision, patch }),
      });
      changed = true;
    }
    if (!changed) return;

    await loadWorkspace();
    state.boardMessage = "Durum Beads'te güncellendi.";
    render();
    setLiveMessage("Issue durumu güncellendi.");
  } catch (error) {
    state.boardMessage = error.message;
    render();
    setLiveMessage("Durum güncellenemedi.");
  }
}

async function openIssue(id) {
  const issue = state.issues.find((item) => item.id === id);
  if (!issue) return;
  let detail = issue;
  if (!state.sample) {
    try {
      detail = await api(`/v0/beads/issues/${encodeURIComponent(id)}`);
    } catch (error) {
      state.loadError = error.message;
    }
  }
  state.detailIssue = detail;
  renderDetail(detail);
  detailDialog.showModal();
}

function renderDetail(issue) {
  const meta = keviMeta(issue);
  const plan = meta.plan || {};
  const p = meta.priority || {};
  const outgoing = outgoingDependencies(issue);
  const existingTargets = new Set(outgoing.map((edge) => edge.depends_on_id || edge.id));
  const candidates = state.issues.filter((candidate) =>
    candidate.id !== issue.id && !existingTargets.has(candidate.id));
  const statusOptions = [
    ["open", "Açık"],
    ["in_progress", "Sürüyor"],
  ];
  if (issue.status && !["open", "in_progress", "closed"].includes(issue.status)) {
    statusOptions.push([issue.status, statusNames[issue.status] || issue.status]);
  }
  detailContent.innerHTML = `
    <div class="dialog-body">
      <header class="dialog-header">
        <div>
          <div class="work-subline"><span class="issue-id">${safe(issue.id)}</span>${typeChip(issue)}${priorityChip(issue)}</div>
          <h2>${safe(issue.title)}</h2>
        </div>
        <button class="icon-button detail-close" type="button" aria-label="Pencereyi kapat">×</button>
      </header>
      ${state.sample ? `<p class="notice">Örnek veri. İçerik düzenlemeleri sunucuya kaydedilmez.</p>` : ""}
      <section class="detail-section">
        <h3>Issue içeriği</h3>
        <label class="field"><span>Başlık</span><input name="detail-title" maxlength="255" value="${safe(issue.title)}" ${state.sample ? "disabled" : ""}></label>
        <label class="field"><span>Neden / bağlam</span><textarea name="detail-description" rows="3" ${state.sample ? "disabled" : ""}>${safe(issue.description || "")}</textarea></label>
        <label class="field"><span>Tasarım notları</span><textarea name="detail-design" rows="2" ${state.sample ? "disabled" : ""}>${safe(issue.design || "")}</textarea></label>
        <label class="field"><span>Kabul kriterleri</span><textarea name="detail-acceptance" rows="3" ${state.sample ? "disabled" : ""}>${safe(issue.acceptance_criteria || "")}</textarea></label>
        <label class="field"><span>Notlar</span><textarea name="detail-notes" rows="3" ${state.sample ? "disabled" : ""}>${safe(issue.notes || "")}</textarea></label>
        ${!state.sample ? `<label class="check-field"><input name="force-notes-overwrite" type="checkbox"><span>Var olan notların üzerine yazmayı onaylıyorum</span></label>` : ""}
      </section>
      <div class="detail-grid">
        <label class="field"><span>Öncelik</span><select name="detail-priority" ${state.sample ? "disabled" : ""}>${[0, 1, 2, 3, 4].map((n) => `<option value="${n}" ${Number(issue.priority ?? 2) === n ? "selected" : ""}>P${n}</option>`).join("")}</select></label>
        ${isDone(issue) ? `<div class="field"><span>Durum</span><span class="detail-value">${safe(statusNames[issue.status] || issue.status || "Kapalı")}</span></div>` : `<label class="field"><span>Durum</span><select name="detail-status" ${state.sample ? "disabled" : ""}>${statusOptions.map(([value, label]) => `<option value="${safe(value)}" ${issue.status === value ? "selected" : ""}>${safe(label)}</option>`).join("")}</select></label>`}
        <label class="field"><span>Atanan kişi</span><input name="detail-assignee" autocomplete="off" value="${safe(issue.assignee || "")}" ${state.sample ? "disabled" : ""}></label>
        <label class="field"><span>Etiketler, virgülle ayır</span><input name="detail-labels" autocomplete="off" value="${safe((issue.labels || []).join(", "))}" ${state.sample ? "disabled" : ""}></label>
        <label class="field"><span>Beads son tarihi</span><input name="detail-due" type="datetime-local" value="${safe(dateTimeLocal(issue.due_at))}" ${state.sample ? "disabled" : ""}></label>
        <label class="field"><span>Yol haritası penceresi</span><select name="detail-window" ${state.sample ? "disabled" : ""}><option value="">Planlanmamış</option>${[["now", "Şimdi"], ["next", "Sırada"], ["later", "Daha sonra"]].map(([value, label]) => `<option value="${value}" ${planWindow(meta) === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>
        <label class="field"><span>Planlanan başlangıç</span><input name="detail-start" type="date" value="${safe(dateInput(plan.start))}" ${state.sample ? "disabled" : ""}></label>
        <label class="field"><span>Planlanan bitiş</span><input name="detail-end" type="date" value="${safe(dateInput(plan.end))}" ${state.sample ? "disabled" : ""}></label>
        <label class="field"><span>Tahmin, dakika</span><input name="detail-estimate" type="number" min="0" value="${safe(issue.estimated_minutes ?? "")}" ${state.sample ? "disabled" : ""}></label>
      </div>
      <section class="detail-section">
        <h3>RICE önceliklendirmesi</h3>
        <div class="detail-grid">
          <label class="field"><span>Erişim</span><input name="rice-reach" type="number" min="0" step="1" value="${safe(p.reach ?? "")}" ${state.sample ? "disabled" : ""}></label>
          <label class="field"><span>Etki, 0 ile 3</span><input name="rice-impact" type="number" min="0" max="3" step="0.25" value="${safe(p.impact ?? "")}" ${state.sample ? "disabled" : ""}></label>
          <label class="field"><span>Güven, yüzde</span><input name="rice-confidence" type="number" min="0" max="100" step="1" value="${safe(p.confidence ?? "")}" ${state.sample ? "disabled" : ""}></label>
          <label class="field"><span>Efor, kişi-ay</span><input name="rice-effort" type="number" min="0.1" step="0.1" value="${safe(p.effort ?? "")}" ${state.sample ? "disabled" : ""}></label>
        </div>
        <p class="muted-line">RICE skoru <span class="score-chip" id="rice-preview">${Number.isFinite(Number(p.score)) ? safe(p.score) : "Hesaplanmadı"}</span>. P0 ile P4 ayrı öncelik alanı olarak kalır.</p>
      </section>
      <section class="detail-section">
        <h3>Bağımlılıklar</h3>
        ${outgoing.length ? `<div class="dependency-list">${outgoing.map((edge) => {
          const targetId = edge.depends_on_id || edge.id;
          const target = state.issues.find((item) => item.id === targetId);
          const edgeType = edge.type || edge.dependency_type || "blocks";
          return `<div class="dependency-row"><span class="type-chip">${safe(edgeType)}</span><span class="dependency-title">${safe(target?.title || targetId)}</span>${!state.sample ? `<button class="text-button" type="button" data-remove-dependency="${safe(targetId)}">Kaldır</button>` : ""}</div>`;
        }).join("")}</div>` : `<p class="muted-line">Bu issue henüz başka bir işe bağlı değil.</p>`}
        ${!state.sample ? `<div class="dependency-editor">
          <label class="field"><span>Bağlanacak iş</span><select name="dependency-target" ${candidates.length ? "" : "disabled"}>${candidates.length ? candidates.map((candidate) => `<option value="${safe(candidate.id)}">${safe(candidate.title)}</option>`).join("") : `<option value="">Bağlanabilecek başka issue yok</option>`}</select></label>
          <label class="field"><span>Bağlantı türü</span><select name="dependency-type"><option value="blocks">Bloke eder</option><option value="related">İlgili</option><option value="validates">Doğrular</option><option value="tracks">Takip eder</option></select></label>
          <button class="button button-secondary" id="add-dependency" type="button" ${candidates.length ? "" : "disabled"}>Bağımlılık ekle</button>
        </div>` : ""}
      </section>
      <div class="dialog-footer">
        <p class="form-message" id="detail-message" aria-live="polite">${safe(state.sample ? "Issue düzenlemek için bir çalışma alanına bağlan." : "")}</p>
        <button class="button button-secondary detail-close" type="button">Kapat</button>
        ${!state.sample && !isDone(issue) ? `<button class="button button-secondary" id="close-issue" type="button">İşi kapat</button>` : ""}
        ${!state.sample && isDone(issue) ? `<button class="button button-secondary" id="reopen-issue" type="button">Yeniden aç</button>` : ""}
        ${!state.sample ? `<button class="button button-primary" id="save-detail" type="button">Değişiklikleri kaydet</button>` : ""}
      </div>
    </div>`;
  detailContent.querySelectorAll(".detail-close").forEach((button) => button.addEventListener("click", () => detailDialog.close()));
  detailContent.querySelector("#save-detail")?.addEventListener("click", () => saveIssueDetail(issue));
  detailContent.querySelector("#close-issue")?.addEventListener("click", () => closeIssue(issue));
  detailContent.querySelector("#reopen-issue")?.addEventListener("click", () => reopenIssue(issue));
  detailContent.querySelector("#add-dependency")?.addEventListener("click", () => addDependency(issue));
  detailContent.querySelectorAll("[data-remove-dependency]").forEach((button) => button.addEventListener("click", () =>
    removeDependency(issue, button.dataset.removeDependency)));
  ["rice-reach", "rice-impact", "rice-confidence", "rice-effort"].forEach((name) => {
    detailContent.querySelector(`[name="${name}"]`)?.addEventListener("input", updateRicePreview);
  });
}

function planWindow(meta) {
  return meta.roadmap_window || "";
}

function outgoingDependencies(issue) {
  const stored = state.dependencies.filter((edge) => edge.issue_id === issue.id);
  if (stored.length) return stored;
  return (issue.dependencies || []).map((edge) => ({
    issue_id: issue.id,
    depends_on_id: edge.id,
    type: edge.dependency_type || edge.type || "related",
  }));
}

async function refreshIssueDetail(issueId) {
  await loadWorkspace();
  const fresh = await api(`/v0/beads/issues/${encodeURIComponent(issueId)}`);
  state.detailIssue = fresh;
  renderDetail(fresh);
}

async function addDependency(issue) {
  const message = detailContent.querySelector("#detail-message");
  const targetId = detailContent.querySelector('[name="dependency-target"]').value;
  const type = detailContent.querySelector('[name="dependency-type"]').value;
  if (!targetId) {
    message.textContent = "Önce bağlanacak bir issue seç.";
    return;
  }
  const button = detailContent.querySelector("#add-dependency");
  button.disabled = true;
  message.textContent = "Bağımlılık ekleniyor…";
  try {
    await api("/v0/beads/dependencies:add", {
      method: "POST",
      body: JSON.stringify({
        actor: "kevi-ui",
        edges: [{ issue_id: issue.id, depends_on_id: targetId, type }],
      }),
    });
    await refreshIssueDetail(issue.id);
    setLiveMessage("Bağımlılık eklendi.");
  } catch (error) {
    message.textContent = error.message;
    button.disabled = false;
  }
}

async function removeDependency(issue, targetId) {
  const message = detailContent.querySelector("#detail-message");
  const button = detailContent.querySelector(`[data-remove-dependency="${CSS.escape(targetId)}"]`);
  if (button) button.disabled = true;
  message.textContent = "Bağımlılık kaldırılıyor…";
  try {
    await api("/v0/beads/dependencies:remove", {
      method: "POST",
      body: JSON.stringify({ actor: "kevi-ui", issue_id: issue.id, depends_on_id: targetId }),
    });
    await refreshIssueDetail(issue.id);
    setLiveMessage("Bağımlılık kaldırıldı.");
  } catch (error) {
    message.textContent = error.message;
    if (button) button.disabled = false;
  }
}

function updateRicePreview() {
  const values = ["rice-reach", "rice-impact", "rice-confidence", "rice-effort"]
    .map((name) => detailContent.querySelector(`[name="${name}"]`).value);
  const preview = detailContent.querySelector("#rice-preview");
  if (values.some((value) => value === "")) {
    preview.textContent = "Eksik";
    return;
  }
  const [reach, impact, confidence, effort] = values.map(Number);
  preview.textContent = effort > 0
    ? String(Number((reach * impact * confidence / 100 / effort).toFixed(2)))
    : "Eforu denetle";
}

async function closeIssue(issue) {
  const message = detailContent.querySelector("#detail-message");
  const closeButton = detailContent.querySelector("#close-issue");
  closeButton.disabled = true;
  message.textContent = "Issue kapatılıyor…";
  try {
    const fresh = await api(`/v0/beads/issues/${encodeURIComponent(issue.id)}`);
    await api(`/v0/beads/issues/${encodeURIComponent(issue.id)}:close`, {
      method: "POST",
      body: JSON.stringify({
        actor: "kevi-ui",
        reason: "Kevi üzerinden tamamlandı",
        expected_version: fresh.revision,
      }),
    });
    detailDialog.close();
    await loadWorkspace();
    setLiveMessage(`${issue.id} kapatıldı.`);
  } catch (error) {
    message.textContent = error.message;
    closeButton.disabled = false;
  }
}

async function reopenIssue(issue) {
  const message = detailContent.querySelector("#detail-message");
  const reopenButton = detailContent.querySelector("#reopen-issue");
  reopenButton.disabled = true;
  message.textContent = "Issue yeniden açılıyor…";
  try {
    const fresh = await api(`/v0/beads/issues/${encodeURIComponent(issue.id)}`);
    await api(`/v0/beads/issues/${encodeURIComponent(issue.id)}:reopen`, {
      method: "POST",
      body: JSON.stringify({
        actor: "kevi-ui",
        reason: "Kevi üzerinden yeniden açıldı",
        expected_version: fresh.revision,
      }),
    });
    detailDialog.close();
    await loadWorkspace();
    setLiveMessage(`${issue.id} yeniden açıldı.`);
  } catch (error) {
    message.textContent = error.message;
    reopenButton.disabled = false;
  }
}

async function saveIssueDetail(issue) {
  const message = detailContent.querySelector("#detail-message");
  const saveButton = detailContent.querySelector("#save-detail");
  message.textContent = "Değişiklikler kaydediliyor…";
  saveButton.disabled = true;
  try {
    const fresh = await api(`/v0/beads/issues/${encodeURIComponent(issue.id)}`);
    const form = detailContent;
    const nextMeta = structuredClone(fresh.metadata || {});
    const currentKevi = nextMeta.kevi && typeof nextMeta.kevi === "object" ? nextMeta.kevi : {};
    const plan = { ...(currentKevi.plan || {}) };
    const start = form.querySelector('[name="detail-start"]').value;
    const end = form.querySelector('[name="detail-end"]').value;
    if (start) plan.start = start; else delete plan.start;
    if (end) plan.end = end; else delete plan.end;
    const windowValue = form.querySelector('[name="detail-window"]').value;
    const riceValues = ["rice-reach", "rice-impact", "rice-confidence", "rice-effort"]
      .map((name) => form.querySelector(`[name="${name}"]`).value);
    const kevi = { ...currentKevi, plan };
    if (windowValue) kevi.roadmap_window = windowValue; else delete kevi.roadmap_window;
    if (riceValues.some((value) => value !== "")) {
      if (riceValues.some((value) => value === "")) {
        throw new Error("Dört RICE alanını da doldur veya tamamını temizle.");
      }
      const [reach, impact, confidence, effort] = riceValues.map(Number);
      if (reach < 0 || impact < 0 || impact > 3 || confidence < 0 || confidence > 100 || effort <= 0) {
        throw new Error("RICE değerleri izin verilen aralığın dışında.");
      }
      kevi.priority = {
        framework: "RICE",
        reach,
        impact,
        confidence,
        effort,
        score: Number((reach * impact * confidence / 100 / effort).toFixed(2)),
      };
    } else {
      delete kevi.priority;
    }
    const patch = {
      title: form.querySelector('[name="detail-title"]').value.trim(),
      description: form.querySelector('[name="detail-description"]').value,
      design: form.querySelector('[name="detail-design"]').value,
      acceptance_criteria: form.querySelector('[name="detail-acceptance"]').value,
      notes: form.querySelector('[name="detail-notes"]').value,
      priority: Number(form.querySelector('[name="detail-priority"]').value),
      assignee: form.querySelector('[name="detail-assignee"]').value.trim(),
      labels: [...new Set(form.querySelector('[name="detail-labels"]').value.split(",").map((label) => label.trim()).filter(Boolean))],
      metadata: { set: { kevi } },
    };
    const status = form.querySelector('[name="detail-status"]')?.value;
    if (status && status !== fresh.status) patch.status = status;
    const estimate = form.querySelector('[name="detail-estimate"]').value;
    patch.estimated_minutes = estimate === "" ? null : Number(estimate);
    const dueAt = form.querySelector('[name="detail-due"]').value;
    patch.due_at = dueAt ? new Date(dueAt).toISOString() : null;
    const nextNotes = patch.notes;
    const notesOverwrite = form.querySelector('[name="force-notes-overwrite"]')?.checked || false;
    if (fresh.notes && nextNotes && fresh.notes !== nextNotes && !notesOverwrite) {
      throw new Error("Var olan notları değiştirmek için onay kutusunu işaretle.");
    }
    const request = {
      actor: "kevi-ui",
      expected_version: fresh.revision,
      patch,
    };
    if (notesOverwrite) request.force_notes_overwrite = true;
    const result = await api(`/v0/beads/issues/${encodeURIComponent(issue.id)}`, {
      method: "PATCH",
      body: JSON.stringify(request),
    });
    state.issues = state.issues.map((item) => item.id === issue.id ? { ...item, ...result.issue } : item);
    state.detailIssue = { ...fresh, ...result.issue, revision: result.revision };
    message.textContent = "Beads'e kaydedildi.";
    setLiveMessage("Issue değişiklikleri kaydedildi.");
    setTimeout(() => {
      if (detailDialog.open) detailDialog.close();
      render();
    }, 350);
  } catch (error) {
    message.textContent = error.message;
    saveButton.disabled = false;
  }
}

function openCreateDialog(type = "") {
  if (state.sample) {
    setLiveMessage("Örnek veri salt okunurdur.");
    return;
  }
  issueForm.reset();
  if (type) issueForm.elements.issue_type.value = type;
  document.querySelector("#issue-form-message").textContent = "";
  issueDialog.showModal();
}

issueForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submit = issueForm.querySelector('[type="submit"]');
  const message = document.querySelector("#issue-form-message");
  submit.disabled = true;
  message.textContent = "Issue oluşturuluyor…";
  const formData = new FormData(issueForm);
  const body = {
    actor: "kevi-ui",
    title: String(formData.get("title") || "").trim(),
    issue_type: String(formData.get("issue_type") || "task"),
    priority: Number(formData.get("priority") || 2),
    description: String(formData.get("description") || ""),
    acceptance_criteria: String(formData.get("acceptance_criteria") || ""),
  };
  try {
    const created = await api("/v0/beads/issues", { method: "POST", body: JSON.stringify(body) });
    state.issues.unshift(created);
    issueDialog.close();
    navigate("backlog");
    setLiveMessage(`${created.id} oluşturuldu.`);
  } catch (error) {
    message.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});

document.querySelector("#add-work").addEventListener("click", () => openCreateDialog());
document.querySelectorAll(".nav-link").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.view)));
document.querySelector(".dialog-close").addEventListener("click", () => issueDialog.close());
document.querySelector(".dialog-cancel").addEventListener("click", () => issueDialog.close());
document.querySelector("#global-search").addEventListener("input", (event) => {
  state.search = event.target.value;
  if (state.view !== "backlog") {
    state.view = "backlog";
  }
  syncFilterUrl();
  const cursor = event.target.selectionStart;
  render();
  const search = document.querySelector("#global-search");
  search.focus();
  search.setSelectionRange(cursor, cursor);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    document.querySelector("#global-search").focus();
  }
});
window.addEventListener("popstate", () => {
  state.view = new URLSearchParams(location.search).get("view") || "overview";
  render();
});

function formatEstimate(minutes) {
  const value = Number(minutes);
  if (!Number.isFinite(value)) return "Yok";
  if (value < 60) return `${value}m`;
  const hours = value / 60;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
}

function dateValue(value) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? Date.now() : Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function dateInput(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "" : date.toISOString().slice(0, 10);
}

function dateTimeLocal(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? String(value) : new Intl.DateTimeFormat("tr-TR", { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function formatShortDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "" : new Intl.DateTimeFormat("tr-TR", { month: "short", day: "numeric" }).format(date);
}

loadWorkspace();
