// Mounts the court clerk, the assistant, in the page's #assistant panel. src/ui/main.js imports this module the first
// time a visitor opens the panel, so the runtime loads only for visitors who want it. Based on the agentify-website
// skill's templates/site.js (https://github.com/cognizant-ai-labs/agentic-web, Apache-2.0).

/**
 * Boots the browser runtime in the clerk's panel.
 *
 * It points the runtime at this folder, so the manifest, network and actions load from the same place as the page.
 * The clerk has no action that cannot be undone, so no action asks for confirmation; the runtime's own dialog would
 * still cover one from elsewhere.
 */
export class AssistantMount {
  /**
   * What the status line and the first chat message say, in the page's languages.
   */
  static TEXT = {
    en: {
      greeting: "Paste your messages. I'll count the sources behind them.",
      needsKey: "Connect an AI to start",
      connected: "Connected.",
      failed: "The clerk couldn't load. The page still works.",
    },
    zh: {
      greeting: "把聊天记录粘贴给我，我来数清背后有几个来源。",
      needsKey: "连接一个 AI 就能开始",
      connected: "书记员已连接。",
      failed: "书记员没能加载，页面照常可用。",
    },
  };

  /**
   * The words for the page's current language.
   *
   * :return: One entry of TEXT.
   */
  static text() {
    return document.documentElement.lang.startsWith("zh") ? AssistantMount.TEXT.zh : AssistantMount.TEXT.en;
  }

  /**
   * The entry of TEXT that the status line shows: needsKey, connected or failed. Null until boot has finished.
   */
  static state = null;

  /**
   * The picture on top of the panel, or null while nothing shows what the clerk does.
   */
  static scene = null;

  /**
   * Have a picture follow the clerk: whether it has a key, which site a consent card asks about, and each call.
   *
   * :param scene: A clerkScene() of src/ui/components/clerk-scene.js.
   */
  static show(scene) {
    AssistantMount.scene = scene;
    scene.connect(!AssistantMount.needsKey(AssistantMount.engine));
    AssistantMount.engine.trace.addEventListener("event", event => scene.read(event.detail));
    document.querySelector("#ns-newchat").addEventListener("click", () => scene.clear());
  }

  /**
   * Boot the runtime and report the result in the status line.
   *
   * :return: The runtime engine, or null when boot failed.
   */
  static async start() {
    const siteBase = new URL("./", import.meta.url).href;
    try {
      // Load the runtime here, so a missing or broken runtime is reported too.
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      AssistantMount.state = AssistantMount.needsKey(booted.engine) ? "needsKey" : "connected";
      AssistantMount.relabel();
      return booted.engine;
    } catch (error) {
      // The page must keep working without the assistant.
      AssistantMount.state = "failed";
      AssistantMount.relabel();
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  /**
   * Write the status line, and the greeting once the chat is there, in the page's current language. src/ui/main.js
   * calls this again when the visitor switches languages.
   */
  static relabel() {
    if (!AssistantMount.state) {
      return;
    }
    document.querySelector("#assistant-status").textContent = AssistantMount.text()[AssistantMount.state];
    AssistantMount.greet();
  }

  /**
   * Tell whether the chat needs the visitor's key before it can answer. This is the same test as the runtime's
   * "API key required" badge in runtime/ui.js.
   *
   * :param engine: The runtime's engine.
   * :return: True when the site uses a real model, does not pay for it, and has no key.
   */
  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  /**
   * Replace the runtime's first chat message with the greeting. Without a key, the runtime's message is a long
   * how-to; the status line says how to start instead. "New chat" keeps the first message, so the greeting stays for
   * the whole visit.
   */
  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.text().greeting;
    }
  }

  /**
   * Ask the visitor to confirm actions before they run. None of this page's actions needs it, so every request,
   * such as a partner site's action, gets the runtime's own dialog.
   *
   * :param items: The actions waiting for confirmation, each with action, origin, effect and arguments.
   * :return: True when the visitor confirms.
   */
  static async review(items) {
    const confirmed = await AssistantMount.defaultReview(items);
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  /**
   * Ask the visitor, with the runtime's consent card, whether to contact a partner site. Focus the card while it
   * waits, then put focus back in the chat.
   *
   * :param info: What the card shows, such as the partner's label and host and the request.
   * :return: The card's answer, unchanged: "allow", "always" or "decline".
   */
  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.scene?.wait(info.peerOrigin, true);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.scene?.wait(info.peerOrigin, false);
    AssistantMount.keepFocusInChat();
    return decision;
  }

  /**
   * Name the newest consent card after its title, for screen readers, and move focus to that title when focus is
   * in the chat or on the page body.
   */
  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) {
      return;
    }
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  /**
   * Put focus back in the chat input when a dialog or the consent card left it on the page body.
   */
  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

// Boot only in a browser. Node tests import this file to check its words.
if (typeof window !== "undefined") {
  await AssistantMount.start();
}
