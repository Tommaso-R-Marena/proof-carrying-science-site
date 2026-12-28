(() => {
  "use strict";

  document.documentElement.classList.add("js");

  // One predictable site-wide map. The original HTML links remain a no-JS fallback.
  // Navigation labels reflect sessions; authorization always remains on the server.
  const accountLinks = [];
  const adminLinks = [];
  // Cloudflare serves clean URLs; local static previews also accept .html.
  const currentName = location.pathname.replace(/\/+$/, "").split("/").pop() || "index.html";
  const currentPath = currentName.endsWith(".html") ? currentName : currentName + ".html";
  const matchPage = (href) => href.split("#")[0].split("?")[0] === currentPath;

  document.querySelectorAll(".navlinks").forEach((links) => {
    links.classList.add("pcs-global-nav");
    links.closest("nav")?.classList.add("pcs-nav-ready");
    links.replaceChildren();

    const addLink = (parent, href, label, className = "") => {
      const anchor = document.createElement("a");
      anchor.href = href;
      anchor.textContent = label;
      if (className) anchor.className = className;
      if (matchPage(href)) anchor.setAttribute("aria-current", "page");
      parent.appendChild(anchor);
      return anchor;
    };
    // The first visit has three choices. Full tool menus remain on tool pages.
    if (["index.html", "experience.html"].includes(currentPath)) {
      addLink(links, "experience.html", "Start here", "nav-primary-link");
      addLink(links, "check-my-files.html", "Check my files");
      addLink(links, "research.html", "Explore research");
      return;
    }
    if (["arena.html","world-builder.html","assurance-fold.html","arena-proof-quest.html","arena-safety-forge.html","forge-duel.html","prooflab.html","meaning-forge.html","arena-countermodel.html","bridge-builder.html","memory-workshop.html","semantic-gauntlet.html","semantic-repair-lab.html","semantic-multistep-lab.html","repair-model-lab.html"].includes(currentPath)) {
      addLink(links, "arena.html", "All games", "nav-primary-link");
      addLink(links, "experience.html", "What is PCS?");
      addLink(links, "research.html", "Explore research");
      return;
    }
    const addMenu = (title, sections, ariaLabel = title) => {
      const details = document.createElement("details");
      details.className = "navmore";
      const summary = document.createElement("summary");
      summary.appendChild(document.createTextNode(title + " "));
      const arrow = document.createElement("span");
      arrow.setAttribute("aria-hidden", "true");
      arrow.textContent = "⌄";
      summary.appendChild(arrow);
      summary.setAttribute("aria-label", ariaLabel);
      const menu = document.createElement("div");
      menu.className = "navmore-menu";
      for (const section of sections) {
        if (section.heading) {
          const heading = document.createElement("span");
          heading.className = "navmore-heading";
          heading.textContent = section.heading;
          menu.appendChild(heading);
        }
        for (const item of section.links) addLink(menu, item[0], item[1]);
      }
      details.append(summary, menu);
      links.appendChild(details);
      if (details.querySelector('[aria-current="page"]')) details.classList.add("current");
      details.addEventListener("toggle", () => {
        if (details.open) links.querySelectorAll(".navmore").forEach((other) => {
          if (other !== details) other.open = false;
        });
      });
      details.addEventListener("keydown", (event) => {
        if (event.key === "Escape") { details.open = false; summary.focus(); }
      });
      return details;
    };

    addLink(links, "experience.html", "Start here", "nav-primary-link");
    addLink(links, "check-my-files.html", "Check my files");
    addLink(links, "review-changes.html", "What changed?");
    addMenu("Try PCS", [
      {heading:"SEE IT IN ACTION",links:[
        ["paper-check.html","Check a paper · which numbers can’t be right"],
        ["live-demo.html","Break a claim · live checks and evidence"],
        ["experience.html","What PCS does · your first investigation"],
        ["research-preview.html","Run a small check"],
        ["package-inspector.html","Inspect a PCS evidence package"],
        ["guided-submission.html?demo=1","Walk through a submission"]
      ]},
      {heading:"FOR RESEARCHERS",links:[
        ["omega-workspace.html","Omega · inspect claims and learned search"],
        ["proof-workbench.html","Proof Workbench · choose, check and share"],
        ["lean-learning-lab.html","Lean learning lab · real goals and trained policies"],
        ["calibration-lab.html","Calibration lab · real measurements and exact prediction limits"],
        ["research-updates.html","Verified research updates · proofs, experiments and limits"],
        ["reasoning-lab.html","Assumption Workbench · explore what follows"],
        ["intervention-lab.html","Intervention Planner · find the smallest change"],
        ["result-anatomy.html","Understand a verification result"],
        ["researcher-pilots.html","Plan an independent pilot"],
        ["project-builder.html","Advanced project mapper"]
      ]}
    ]);
    addMenu("Play & help", [
      {heading:"PLAY WITHOUT AN ACCOUNT",links:[
        ["world-builder.html","World Builder · start with keys and doors"],
        ["arena.html","PCS Arena · browse all games"],
        ["assurance-fold.html","Assurance Fold · arrange claims until the board cools"],
        ["paper-demos.html","Paper Demos · real data + Lean receipts"],
        ["evidence-atlas.html","Evidence Atlas · real papers, repos, supplements"],
        ["bridge-builder.html","Bridge Builder · learn with actual Lean proofs"],
        ["meaning-forge.html","Meaning Forge · English ↔ Lean interpretation"],
        ["arena-safety-forge.html","Safety Forge · break and repair a toy agent"],
        ["prooflab.html","ProofLab · plan how to check real theorems"],
        ["forge-duel.html","Shield Duel · quick policy tournament"],
        ["arena-proof-quest.html","Proof Quest · beginner prerequisite puzzles"]
      ]},
      {heading:"DO REAL WORK",links:[
        ["tasks.html","Needed tasks"],
        ["workboard.html","My work pipeline · track a submission"],
        ["reviewer-desk.html","Reviewer Desk · qualified semantic review"],
        ["contribute.html","How to contribute"],
        ["roles.html","Ongoing roles"],
        ["task-graph.html","Task dependency map"]
      ]}
    ]);
    addMenu("Trust & research", [
      {heading:"WHAT PCS CAN AND CANNOT CLAIM",links:[
        ["trust.html","Trust Center"],
        ["capabilities.html","What actually runs · models and tools"],
        ["validation.html","Validation evidence"],
        ["trust-explorer.html","Interactive trust explorer"],
        ["result-anatomy.html","Read a result correctly"]
      ]},
      {heading:"TECHNICAL DETAILS",links:[
        ["architecture.html","Architecture"],
        ["research.html","Research program"],
        ["mvp.html","v0.6 verifier"],
        ["governance.html","Governance"]
      ]},
      {heading:"ABOUT",links:[
        ["organizations.html","For organizations"],
        ["fund.html","Funding and support"],
        ["privacy.html","Privacy"],
        ["contact.html","Contact"]
      ]}
    ], "Trust, research, and organization information");

    const quickButton=document.createElement("button");
    quickButton.type="button";quickButton.className="nav-quickfind";
    quickButton.setAttribute("aria-label","Find a PCS page");
    quickButton.textContent="⌕ Find page";
    quickButton.addEventListener("click",()=>openQuick());
    links.appendChild(quickButton);
    const account = addLink(links, "account.html", "Account sign in", "nav-account-entry");
    const admin = addLink(links, "admin-login.html", "Admin sign in", "nav-admin-entry");
    accountLinks.push(account);
    adminLinks.push(admin);

    document.addEventListener("click", (event) => {
      links.querySelectorAll(".navmore").forEach((menu) => {
        if (menu.open && !menu.contains(event.target)) menu.open = false;
      });
    });
  });

  // Browse the actual site map without sending a search query to any server.
  // An offline-first command palette works on desktop, keyboard and mobile.
  const siteShortcuts=[
    ["Check a paper","paper-check.html","Paste text or open a PDF and see which numbers can’t be right","Use PCS"],
    ["What changed?","review-changes.html","Compare recurring exports with rules and original-file Lean checks","Use PCS"],
    ["Try the workflows","usability-study.html","Optional private newcomer task study; no human results asserted","Use PCS"],
    ["Check my files","check-my-files.html","Find shared IDs in your own CSV exports and save a reusable check","Use PCS"],
    ["Start here","experience.html","Test a rule and save evidence in three steps","Explore"],
    ["Live PCS demo","live-demo.html","Find a counterexample, replay it and export checkable evidence","Try PCS"],
    ["Assurance Fold","assurance-fold.html","Arrange claim tokens and cool the board","Play"],
    ["Paper Demos","paper-demos.html","Penguins package replay and fresh Lean receipts","Try PCS"],
    ["Evidence Atlas","evidence-atlas.html","Real DOIs, journals, repos, and supplements behind the demos","Explore"],
    ["Safety Forge","arena-safety-forge.html","Build and check toy AI safety shields","Play"],
    ["Shield Duel","forge-duel.html","Blind AI policy decisions, human reason tags and checked outcomes","Play"],
    ["Proof Quest","arena-proof-quest.html","Learn prerequisite logic through puzzles","Play"],
    ["ProofLab","prooflab.html","40 indexed Lean targets, 22 source-grounded playable missions","Play"],
    ["PCS Arena","arena.html","Games and research challenges","Play"],
    ["Bridge Builder","bridge-builder.html","Build real Lean proof bridges, learn induction and optionally donate checked choices","Play"],
    ["Lean learning lab","lean-learning-lab.html","Enter mathematics, inspect real Lean states and compare trained proof policies","Try PCS"],
    ["Calibration lab","calibration-lab.html","Inspect real yacht measurements, exact fits and sharp prediction limits","Try PCS"],
    ["Verified research updates","research-updates.html","Protected Aristotle, transport, trace and calibration results","Research"],
    ["Meaning Forge","meaning-forge.html","Repair English/Lean quantifiers, negation and logical structure","Play"],
    ["Research preview","research-preview.html","Editable local AI and science checks","Try PCS"],
    ["Guided submission","guided-submission.html?demo=1","Project to evidence, step by step","Try PCS"],
    ["Package inspector","package-inspector.html","Open and inspect a PCS package","Try PCS"],
    ["Verification results","result-anatomy.html","Understand every result layer","Try PCS"],
    ["Project mapper","project-builder.html","Discover candidate claims in your own files","Try PCS"],
    ["Omega workspace","omega-workspace.html","Trace claims, compare actual models and replay checked repairs","Try PCS"],
    ["Assumption Workbench","reasoning-lab.html","Check logical premises, explore counterexamples and find conflicting assumptions","Try PCS"],
    ["Intervention Planner","intervention-lab.html","Find minimum-cost plans, count optimal solutions and challenge your own proposal","Try PCS"],
    ["v0.6 verifier","mvp.html","Command-line package verification workflow","Try PCS"],
    ["Legacy threat lab","demo.html","Frozen v0.5 adversarial parity simulation","Try PCS"],
    ["Needed tasks","tasks.html","Live, curated volunteer work","Get involved"],
    ["My work pipeline","workboard.html","Track assignments, checks, review and promotion","Get involved"],
    ["Reviewer Desk","reviewer-desk.html","L5/L6 independent research annotation review","Get involved"],
    ["Contributor roles","roles.html","Longer-term responsibilities","Get involved"],
    ["Contribute","contribute.html","Join as a new contributor","Get involved"],
    ["Task dependency map","task-graph.html","Understand task ordering and blockers","Get involved"],
    ["Commons overview","commons.html","What the community is building","Get involved"],
    ["Independent pilots","researcher-pilots.html","Pilot studies and claims to reproduce","Research"],
    ["Trust Center","trust.html","Assumptions and external boundaries","Research"],
    ["Trust Explorer","trust-explorer.html","Inspect exact trust boundaries","Research"],
    ["Validation","validation.html","Evidence for published testing claims","Research"],
    ["Validation registry","validation-registry.html","Find individually documented validation","Research"],
    ["Architecture","architecture.html","Technical design of PCS","Research"],
    ["AI safety research","research.html","Projects and research program","Research"],
    ["Governance","governance.html","How assurance decisions are governed","About"],
    ["Organizations","organizations.html","How labs can run a pilot","About"],
    ["Support PCS","fund.html","Funding and public-good contributions","About"],
    ["Privacy","privacy.html","Gameplay research consent and deletion","About"],
    ["Contact","contact.html","Get in touch","About"],
    ["My account","account.html","Dashboard, applications and settings","Account"],
    ["Admin sign in","admin-login.html","Separate privileged administration","Account"]
  ];
  const quick=document.createElement("dialog");quick.id="pcsQuickFind";quick.className="pcs-quick-dialog";
  quick.setAttribute("aria-labelledby","pcsQuickTitle");
  const quickHeader=document.createElement("div");quickHeader.className="pcs-quick-header";
  const quickTitle=document.createElement("h2");quickTitle.id="pcsQuickTitle";quickTitle.textContent="Find your place in PCS";
  const quickClose=document.createElement("button");quickClose.type="button";quickClose.className="pcs-quick-close";
  quickClose.setAttribute("aria-label","Close page finder");quickClose.textContent="✕";
  quickClose.addEventListener("click",()=>quick.close());
  quickHeader.append(quickTitle,quickClose);
  const quickSearch=document.createElement("input");quickSearch.type="search";quickSearch.id="pcsQuickInput";
  quickSearch.placeholder="Search pages, topics, or activities…";
  quickSearch.setAttribute("aria-label","Search PCS pages");
  const quickResults=document.createElement("div");quickResults.id="pcsQuickResults";
  quickResults.className="pcs-quick-results";quickResults.setAttribute("aria-live","polite");
  const quickHelp=document.createElement("p");quickHelp.className="pcs-quick-help";
  quickHelp.textContent="Press / or Ctrl/⌘+K anywhere to open. Arrow keys select a page. All results are local site links.";
  quick.append(quickHeader,quickSearch,quickResults,quickHelp);
  document.body.appendChild(quick);
  const renderQuick=()=>{
    quickResults.replaceChildren();
    const query=quickSearch.value.trim().toLowerCase();
    const ranked=siteShortcuts.filter(x=>(x[0]+" "+x[2]+" "+x[3]).toLowerCase().includes(query)).slice(0,18);
    for(const [title,href,description,group] of ranked){
      const anchor=document.createElement("a");anchor.href=href;anchor.className="pcs-quick-item";
      const name=document.createElement("strong");name.textContent=title;
      const detail=document.createElement("small");detail.textContent=description;
      const category=document.createElement("span");category.textContent=group;
      const main=document.createElement("div");main.append(name,detail);anchor.append(main,category);
      quickResults.appendChild(anchor);
    }
    if(!ranked.length){const p=document.createElement("p");p.textContent="No matching pages. Try 'game', 'verify', 'task', or 'trust'.";quickResults.appendChild(p);}
  };
  const openQuick=()=>{
    if(!quick.open){quickSearch.value="";renderQuick();quick.showModal();}
    quickSearch.focus();
  };
  quickSearch.addEventListener("input",renderQuick);
  quickSearch.addEventListener("keydown",event=>{
    const links=[...quickResults.querySelectorAll("a")];
    if(event.key==="ArrowDown"||event.key==="ArrowUp"){
      event.preventDefault();
      if(links.length)(event.key==="ArrowDown"?links[0]:links.at(-1)).focus();
    }else if(event.key==="Enter"&&links.length){event.preventDefault();links[0].click();}
  });
  quickResults.addEventListener("keydown",event=>{
    const links=[...quickResults.querySelectorAll("a")],current=links.indexOf(document.activeElement);
    if(current<0)return;
    if(event.key==="ArrowDown"||event.key==="ArrowUp"){
      event.preventDefault();links[(current+(event.key==="ArrowDown"?1:-1)+links.length)%links.length].focus();
    }else if(event.key==="Escape"){quick.close();}
  });
  quick.addEventListener("click",event=>{if(event.target===quick)quick.close();});
  quick.addEventListener("keydown",event=>{if(event.key==="Escape"){event.preventDefault();quick.close();}});
  document.addEventListener("keydown",event=>{
    const target=event.target;
    const typing=target?.isContentEditable||["INPUT","TEXTAREA","SELECT"].includes(target?.tagName);
    if((event.key==="k"&&(event.metaKey||event.ctrlKey))||(event.key==="/"&&!typing&&!event.altKey&&!event.metaKey&&!event.ctrlKey)){
      event.preventDefault();openQuick();
    }
  });

  const content = document.querySelector("main");
  if (content) {
    if (!content.id) content.id = "pcsMain";
    if (!content.hasAttribute("tabindex")) content.tabIndex = -1;
    const skip = document.createElement("a");
    skip.className = "pcs-skip";
    skip.href = "#" + content.id;
    skip.textContent = "Skip to content";
    skip.addEventListener("click", () => content.focus());
    document.body.prepend(skip);
  }

  // Keep bookmarked research sections reachable when their catalogue is folded.
  const revealSection = () => {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (_) { return; }
    const target = document.getElementById(id);
    if (!target) return;
    let opened = false;
    for (let parent = target; parent; parent = parent.parentElement) {
      if (parent.tagName === "DETAILS" && !parent.open) { parent.open = true; opened = true; }
    }
    if (opened) requestAnimationFrame(() => target.scrollIntoView({block:"start"}));
  };
  addEventListener("hashchange", revealSection);
  revealSection();

  // Native, accessible breadcrumbs help readers return to the right collection.
  const breadcrumbParents={
    "review-changes.html":["Use PCS","What changed?"],
    "usability-study.html":["Use PCS","Try the workflows"],
    "check-my-files.html":["Use PCS","Check my files"],
    "paper-check.html":["Use PCS","Check a paper"],
    "experience.html":["Start here"],
    "arena.html":["Play Arena"],"arena-proof-quest.html":["Play Arena","Proof Quest"],
    "assurance-fold.html":["Play Arena","Assurance Fold"],
    "evidence-atlas.html":["Play Arena","Evidence Atlas"],
    "prooflab.html":["Play Arena","ProofLab"],
    "arena-safety-forge.html":["Play Arena","Safety Forge"],
    "guided-submission.html":["Use PCS","Guided submission"],
    "research-preview.html":["Use PCS","Research preview"],
    "result-anatomy.html":["Use PCS","Verification results"],
    "package-inspector.html":["Use PCS","Package inspector"],
    "project-builder.html":["Use PCS","Project mapper"],
    "mvp.html":["Use PCS","v0.6 verifier"],
    "tasks.html":["Get involved","Needed tasks"],"roles.html":["Get involved","Roles"],
    "task-graph.html":["Get involved","Task dependencies"],
    "trust.html":["Research","Trust Center"],"validation.html":["Research","Validation"]
  };
  const labels=breadcrumbParents[currentPath],main=document.querySelector("main");
  if(labels&&main){
    const crumb=document.createElement("nav");crumb.className="pcs-crumbs";crumb.setAttribute("aria-label","Breadcrumb");
    const ol=document.createElement("ol");
    const home=document.createElement("a");home.href="index.html";home.textContent="Home";
    const first=document.createElement("li");first.appendChild(home);ol.appendChild(first);
    labels.forEach((label,index)=>{
      const li=document.createElement("li");
      if(index===labels.length-1){const span=document.createElement("span");span.setAttribute("aria-current","page");span.textContent=label;li.appendChild(span);}
      else{const a=document.createElement("a");a.href=label==="Play Arena"?"arena.html":label==="Use PCS"?"experience.html":label==="Get involved"?"commons.html":"research.html";a.textContent=label;li.appendChild(a);}
      ol.appendChild(li);
    });
    crumb.appendChild(ol);main.prepend(crumb);
  }

  // Two independent sessions: an ordinary L0–L6 account is not admin authority.
  // Default links remain usable if the status endpoints are offline.
  const readSession = async (path) => {
    if (path !== "/api/me" && path !== "/api/admin/session") return null;
    try {
      const response = await fetch(path, {credentials:"same-origin",cache:"no-store"});
      return response.ok ? await response.json() : null;
    } catch (_) { return null; }
  };
  if (accountLinks.length || adminLinks.length) {
    Promise.all([readSession("/api/me"), readSession("/api/admin/session")]).then(([me, admin]) => {
      if (me?.authenticated && me.user) {
        const level = Number(me.user.display_level ?? me.user.level);
        accountLinks.forEach((link) => {
          link.textContent = Number.isFinite(level) ? "My dashboard · L" + level : "My dashboard";
          link.title = "Your contributor profile, eligibility, tasks and notifications";
        });
      }
      if (admin?.authenticated) {
        adminLinks.forEach((link) => {
          link.href = "admin.html";
          link.textContent = "Admin Center";
          link.title = "Open your separately authenticated Admin Center";
          if (currentPath === "admin.html") link.setAttribute("aria-current", "page");
        });
      }
    });
  }

  document.querySelectorAll("nav").forEach((nav) => {
    const links = nav.querySelector(".navlinks");
    if (!links) return;

    const button = document.createElement("button");
    button.className = "navtoggle";
    button.type = "button";
    button.setAttribute("aria-label", "Open navigation");
    button.setAttribute("aria-expanded", "false");
    button.innerHTML = '<span></span><span></span><span></span>';
    nav.insertBefore(button, links);

    const close = () => {
      links.classList.remove("open");
      button.classList.remove("open");
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-label", "Open navigation");
      const more = links.querySelector(".navmore");
      if (more) more.open = false;
    };

    button.addEventListener("click", () => {
      const open = !links.classList.contains("open");
      links.classList.toggle("open", open);
      button.classList.toggle("open", open);
      button.setAttribute("aria-expanded", String(open));
      button.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    });

    links.addEventListener("click", (event) => {
      if (event.target.closest("a")) close();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });

    window.addEventListener("resize", () => {
      if (window.innerWidth > 900) close();
    });
  });

  document.querySelectorAll(".tabs").forEach((tablist, listIndex) => {
    tablist.setAttribute("role", "tablist");
    const tabs = [...tablist.querySelectorAll(".tab")];
    tabs.forEach((tab, tabIndex) => {
      const key = tab.dataset.tab;
      const panel = key ? document.getElementById("tab-" + key) : null;
      if (!tab.id) tab.id = `tab-${listIndex}-${tabIndex}`;
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", tab.classList.contains("active") ? "true" : "false");
      if (panel) {
        tab.setAttribute("aria-controls", panel.id);
        panel.setAttribute("role", "tabpanel");
        panel.setAttribute("aria-labelledby", tab.id);
      }
      tab.addEventListener("click", () => {
        tabs.forEach((other) => other.setAttribute("aria-selected", other === tab ? "true" : "false"));
      });
      tab.addEventListener("keydown", (event) => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
        event.preventDefault();
        let next = tabIndex;
        if (event.key === "ArrowLeft") next = (tabIndex - 1 + tabs.length) % tabs.length;
        if (event.key === "ArrowRight") next = (tabIndex + 1) % tabs.length;
        if (event.key === "Home") next = 0;
        if (event.key === "End") next = tabs.length - 1;
        tabs[next].focus();
        tabs[next].click();
      });
    });
  });

  document.querySelectorAll("[data-copy]").forEach((button) => {
    button.addEventListener("click", async () => {
      const value = button.getAttribute("data-copy") || "";
      const original = button.textContent;
      try {
        await navigator.clipboard.writeText(value);
        button.textContent = "Copied";
      } catch {
        button.textContent = "Copy unavailable";
      }
      window.setTimeout(() => { button.textContent = original; }, 1400);
    });
  });
  const analyticsHost = "proof-carrying-science-site.marenatommaso.workers.dev";
  if (location.hostname === analyticsHost && !document.querySelector('script[data-pcs-web-analytics]')) {
    const beacon = document.createElement("script");
    beacon.type = "module";
    beacon.src = "https://static.cloudflareinsights.com/beacon.min.js";
    beacon.dataset.cfBeacon = JSON.stringify({token: "ea09d5072ce041ea893b5e0092815294"});
    beacon.dataset.pcsWebAnalytics = "true";
    document.head.appendChild(beacon);
  }
})();
