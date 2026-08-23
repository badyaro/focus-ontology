// SPDX-FileCopyrightText: 2026 Institute of Software Systems, NAS of Ukraine
// SPDX-License-Identifier: Apache-2.0

/**
 * i18n.js — the bilingual (UK/EN) dictionary of FOCUS interface strings.
 *
 * No external framework: `t(key, vars)` returns the string for the current
 * language with `{name}` placeholders substituted, and `applyStaticI18n()`
 * fills in the text of every element carrying a `data-i18n*` attribute. The
 * language is stored in `localStorage`; the default comes from
 * `navigator.language`, falling back to Ukrainian.
 */

const STORAGE_KEY = "focus_lang";

const translations = {
  uk: {
    app_title: "ФОКУС",
    app_subtitle: "Інтерактивний відбір підмножини знань з довільної OWL/RDF-онтології",
    app_description:
      "Завантажте OWL/RDF/TTL/JSON-LD файл — граф розбирається і відображається " +
      "прямо в браузері, жоден файл нікуди не надсилається. Виділіть релевантні " +
      "концепти правою кнопкою миші й збережіть підмножину як тезаурус задачі " +
      "або підонтологію.",

    file_label: "Файл (owl / rdf / ttl / jsonld)",
    btn_load: "Завантажити",
    labels_label: "Підписи вузлів",
    btn_labels_always: "Завжди",
    btn_labels_onclick: "За кліком",

    status_initial: "Оберіть файл і натисніть «Завантажити».",
    status_choose_file_first: "Оберіть файл спочатку.",
    status_parsing: "Розбір файлу «{file}»…",
    status_parse_error: "Помилка розбору: {msg}",
    status_loaded: "Завантажено: {nodes} вузлів, {edges} ребер.",
    warning_large_graph:
      "Граф містить {count} вузлів (> {limit}) — суцільна структура буде " +
      "нечитабельною. Граф відмальовано повністю, але для роботи краще подати " +
      "менший фрагмент структури знань.",
    warning_lenient:
      "Розбір виконано в толерантному режимі: виявлено помилку («{msg}»). " +
      "Частину триплетів могло бути пропущено мовчки — точна кількість " +
      "пропущених невідома, бібліотека парсингу її не повідомляє. Розібрано: " +
      "{nodes} вузлів, {edges} ребер.",

    graph_placeholder: "Граф з'явиться тут після завантаження файлу.",

    legend_class: "клас",
    legend_instance: "екземпляр",
    legend_property: "властивість",
    legend_selected: "виділено",
    legend_current: "поточний концепт",

    detail_title: "Поточний концепт",
    detail_placeholder:
      "Клацніть вузол на графі, щоб побачити характеристики (в т.ч. " +
      "відношення). Правою кнопкою — контекстне меню операцій.",
    detail_attrs: "Атрибути",
    detail_outgoing: "Вихідні відношення ({n})",
    detail_incoming: "Вхідні відношення ({n})",
    edge_detail_title: "Відношення",
    edge_detail_type: "Тип:",

    selected_header: "Виділено ({n})",
    btn_clear: "Очистити",
    btn_only_selected_off: "Показати тільки виділені",
    btn_only_selected_on: "Показати весь граф",
    selected_none: "Нічого не виділено.",
    msg_only_selected_needs_selection: "Спочатку виділіть хоча б один концепт.",
    msg_only_selected_auto_off: "Виділення порожнє — показано весь граф.",

    relations_title: "Відношення між обраними",
    relations_none: "Відношень не знайдено.",

    export_title: "Зберегти виділення",
    export_mode_simple: "Простий — список концептів (тезаурус задачі)",
    export_mode_subgraph: "Складний — підграф структури знань (owl/rdf)",
    export_format_txt: "Текст (.txt)",
    export_format_json: "JSON (.json)",
    export_format_skos_turtle: "SKOS Turtle (.ttl)",
    export_format_skos_rdfxml: "SKOS RDF/XML (.rdf)",
    export_format_turtle: "Turtle (.ttl)",
    export_format_rdfxml: "RDF/XML (.rdf)",
    export_name_placeholder: "Ім'я набору",
    btn_save: "Зберегти",
    export_footnote:
      "«Складний» вихід без reasoner-а — чесне замикання по вже завантажених " +
      "триплетах, формальна консистентність результату не гарантується.",
    msg_select_before_save: "Спершу виділіть хоча б один концепт.",
    status_building_file: "Формування файлу…",
    status_saved: "Збережено: {file}",
    status_save_error: "Помилка збереження: {msg}",

    saved_sets_title: "Набори за цю сесію",
    saved_sets_none: "Немає збережених наборів.",
    saved_sets_download_link: "завантажити",
    msg_redownload_needs_reload:
      "Спершу завантажте той самий файл — набір посилається на його вузли.",

    ctx_current_prefix: "Поточний концепт: {label}",
    ctx_current_none: "Поточний концепт не обрано",
    ctx_op1: "1. Підкласи поточного концепта",
    ctx_op2: "2. Екземпляри поточного концепта",
    ctx_op3: "3. Пов'язані конкретним відношенням (поточний) …",
    ctx_op4: "4. Пов'язані будь-яким відношенням (поточний)",
    ctx_op5: "5. Пов'язані конкретним відношенням (усі виділені) …",
    ctx_op6: "6. Пов'язані будь-яким відношенням (усі виділені)",
    ctx_op7: "7. Показати всі відношення між обраними",
    ctx_op8: "8. Показати відношення певного типу між обраними …",
    ctx_submenu_title: "Оберіть тип відношення",
    ctx_submenu_empty: "(відношень не знайдено)",
    msg_no_concepts_for_op: "Немає концептів для цієї операції.",

    fullscreen_enter_title: "Розгорнути на все вікно",
    fullscreen_exit_title: "Вийти з повноекранного",

    help_link: "Довідка",
    help_link_title: "Посібник користувача (відкриється в новій вкладці)",
  },

  en: {
    app_title: "FOCUS",
    app_subtitle: "Interactive selection of a knowledge subgraph from any OWL/RDF ontology",
    app_description:
      "Load an OWL/RDF/TTL/JSON-LD file — the graph is parsed and rendered " +
      "entirely in the browser, no file ever leaves it. Select relevant " +
      "concepts with a right click and save the subset as a task thesaurus " +
      "or a sub-ontology.",

    file_label: "File (owl / rdf / ttl / jsonld)",
    btn_load: "Load",
    labels_label: "Node labels",
    btn_labels_always: "Always",
    btn_labels_onclick: "On click",

    status_initial: "Choose a file and click “Load”.",
    status_choose_file_first: "Choose a file first.",
    status_parsing: "Parsing file “{file}”…",
    status_parse_error: "Parse error: {msg}",
    status_loaded: "Loaded: {nodes} nodes, {edges} edges.",
    warning_large_graph:
      "The graph has {count} nodes (> {limit}) — a fully rendered structure " +
      "will be unreadable. The graph has been drawn in full, but a smaller " +
      "fragment of the knowledge structure works better.",
    warning_lenient:
      "Parsing ran in lenient mode: an error was detected (“{msg}”). " +
      "Some triples may have been silently skipped — the exact number of " +
      "skipped triples is unknown, the parsing library does not report it. " +
      "Parsed: {nodes} nodes, {edges} edges.",

    graph_placeholder: "The graph will appear here after loading a file.",

    legend_class: "class",
    legend_instance: "instance",
    legend_property: "property",
    legend_selected: "selected",
    legend_current: "current concept",

    detail_title: "Current concept",
    detail_placeholder:
      "Click a node in the graph to see its properties (incl. relations). " +
      "Right-click opens the operations context menu.",
    detail_attrs: "Attributes",
    detail_outgoing: "Outgoing relations ({n})",
    detail_incoming: "Incoming relations ({n})",
    edge_detail_title: "Relation",
    edge_detail_type: "Type:",

    selected_header: "Selected ({n})",
    btn_clear: "Clear",
    btn_only_selected_off: "Show only selected",
    btn_only_selected_on: "Show full graph",
    selected_none: "Nothing selected.",
    msg_only_selected_needs_selection: "Select at least one concept first.",
    msg_only_selected_auto_off: "Selection is empty — showing the full graph.",

    relations_title: "Relations among selected",
    relations_none: "No relations found.",

    export_title: "Save selection",
    export_mode_simple: "Simple — list of concepts (task thesaurus)",
    export_mode_subgraph: "Complex — knowledge subgraph (owl/rdf)",
    export_format_txt: "Text (.txt)",
    export_format_json: "JSON (.json)",
    export_format_skos_turtle: "SKOS Turtle (.ttl)",
    export_format_skos_rdfxml: "SKOS RDF/XML (.rdf)",
    export_format_turtle: "Turtle (.ttl)",
    export_format_rdfxml: "RDF/XML (.rdf)",
    export_name_placeholder: "Set name",
    btn_save: "Save",
    export_footnote:
      "The “complex” export has no reasoner — it is an honest closure " +
      "over the already-loaded triples; formal consistency of the result is " +
      "not guaranteed.",
    msg_select_before_save: "Select at least one concept first.",
    status_building_file: "Building file…",
    status_saved: "Saved: {file}",
    status_save_error: "Save error: {msg}",

    saved_sets_title: "Sets from this session",
    saved_sets_none: "No saved sets.",
    saved_sets_download_link: "download",
    msg_redownload_needs_reload:
      "Load the same file first — the set refers to its nodes.",

    ctx_current_prefix: "Current concept: {label}",
    ctx_current_none: "No current concept selected",
    ctx_op1: "1. Subclasses of the current concept",
    ctx_op2: "2. Instances of the current concept",
    ctx_op3: "3. Related by a specific relation (current) …",
    ctx_op4: "4. Related by any relation (current)",
    ctx_op5: "5. Related by a specific relation (all selected) …",
    ctx_op6: "6. Related by any relation (all selected)",
    ctx_op7: "7. Show all relations among selected",
    ctx_op8: "8. Show relations of a specific type among selected …",
    ctx_submenu_title: "Choose relation type",
    ctx_submenu_empty: "(no relations found)",
    msg_no_concepts_for_op: "No concepts for this operation.",

    fullscreen_enter_title: "Expand to full screen",
    fullscreen_exit_title: "Exit full screen",

    help_link: "Help",
    help_link_title: "User guide (opens in a new tab)",
  },
};

let currentLang = null;

/** Picks the default language: the stored one -> navigator.language -> 'uk'. */
export function detectDefaultLang() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === "uk" || stored === "en") return stored;
  } catch (_e) {
    /* localStorage недоступний (приватний режим) — ігнорується */
  }
  const nav = (navigator.language || "uk").toLowerCase();
  if (nav.startsWith("uk")) return "uk";
  if (nav.startsWith("en")) return "en";
  return "uk";
}

/** The currently active language, initialised lazily from detectDefaultLang. */
export function getLang() {
  if (currentLang === null) currentLang = detectDefaultLang();
  return currentLang;
}

/** Switches the language, stores the choice in localStorage and updates `<html lang>`. */
export function setLang(lang) {
  if (lang !== "uk" && lang !== "en") return;
  currentLang = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch (_e) {
    /* ігнорується */
  }
  document.documentElement.lang = lang;
}

/** Translation for a key, with `{placeholders}` substituted from `vars`. */
export function t(key, vars) {
  const dict = translations[getLang()] || translations.uk;
  let str = dict[key] ?? translations.uk[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

/** Applies translations to every data-i18n(-placeholder|-title) element under root. */
export function applyStaticI18n(root = document) {
  root.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.getAttribute("data-i18n"));
  });
  root.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.setAttribute("placeholder", t(el.getAttribute("data-i18n-placeholder")));
  });
  root.querySelectorAll("[data-i18n-title]").forEach((el) => {
    el.setAttribute("title", t(el.getAttribute("data-i18n-title")));
  });
}
