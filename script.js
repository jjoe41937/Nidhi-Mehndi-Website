import { db, collection, addDoc, serverTimestamp } from "./firebase.js";

("use strict");

const $$ = (selector, parent = document) => [
  ...parent.querySelectorAll(selector),
];
const prefersReducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
).matches;
const hideDecorativeIcons = () => {
  document
    .querySelectorAll("i")
    .forEach((icon) => icon.setAttribute("aria-hidden", "true"));
};
// Web3Forms access keys are public by design; restrict this key to the production domain in Web3Forms.

const BOOKING_MIN_COMPLETION_MS = 2500;
const BOOKING_RATE_LIMIT_MS = 60000;
const BOOKING_LAST_SUBMISSION_KEY = "nidhi-booking-last-submission";
// Google Analytics 4 Measurement ID for the entire site.
const GA_MEASUREMENT_ID = "G-XJLGV5E7QV";

// File extensions we treat as downloads for file download tracking.
const DOWNLOAD_FILE_TYPES = /\.(pdf|zip|docx|xlsx|pptx|png|jpe?g|gif|svg)$/i;

// Scroll thresholds used to send scroll-depth analytics events.
const SCROLL_DEPTH_THRESHOLDS = [25, 50, 75, 90];

// Safe wrapper around gtag to queue events until the GA script has loaded.
function gtagPush() {
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag === "function") {
    window.gtag.apply(window, arguments);
  } else {
    window.dataLayer.push(arguments);
  }
}

// Sends a page_view event manually so we can support SPA-style navigation.
function trackPageView(
  pagePath = location.pathname + location.search + location.hash,
) {
  gtagPush("config", GA_MEASUREMENT_ID, {
    page_path: pagePath,
    page_location: location.href,
    page_title: document.title,
  });
}

// Generic event tracker for custom GA4 event names.
function trackEvent(eventName, params = {}) {
  gtagPush(
    "event",
    eventName,
    Object.assign({ send_to: GA_MEASUREMENT_ID }, params),
  );
}

// Initialize Analytics event tracking and SPA compatibility.
function initAnalytics() {
  if (!GA_MEASUREMENT_ID) return;
  trackPageView();
  initSpaPageViewTracking();
  initOutboundAndDownloadTracking();
  initScrollTracking();
  initContactAndCtaTracking();
  initPricingViewTracking();
}

// Track page view events for SPA-like hash navigation and browser history changes.
function initSpaPageViewTracking() {
  window.addEventListener("hashchange", () => trackPageView());
  window.addEventListener("popstate", () => trackPageView());
}

// Attach outbound link and download tracking to all links on the page.
function initOutboundAndDownloadTracking() {
  $$("a[href]").forEach((link) => {
    const url = link.href;
    try {
      const targetUrl = new URL(url, location.href);
      const isExternal = targetUrl.origin !== location.origin;
      const isDownload = DOWNLOAD_FILE_TYPES.test(targetUrl.pathname);

      if (isExternal || isDownload) {
        link.addEventListener("click", () => {
          if (isDownload) {
            trackEvent("file_download", {
              file_name: targetUrl.pathname.split("/").pop(),
              file_extension: targetUrl.pathname.split(".").pop(),
              link_text:
                link.textContent.trim() ||
                link.getAttribute("aria-label") ||
                "download",
            });
          }

          if (isExternal) {
            trackEvent("outbound_click", {
              link_url: targetUrl.href,
              link_text:
                link.textContent.trim() ||
                link.getAttribute("aria-label") ||
                targetUrl.hostname,
              link_domain: targetUrl.hostname,
            });
          }
        });
      }
    } catch {
      // Ignore invalid URLs.
    }
  });
}

// Track scroll depth thresholds as users move through the landing page.
function initScrollTracking() {
  const trackedDepths = new Set();
  let timer = null;
  const onScroll = () => {
    const scrollPosition = window.scrollY + window.innerHeight;
    const documentHeight = document.documentElement.scrollHeight;
    const progress = Math.min(
      100,
      Math.round((scrollPosition / documentHeight) * 100),
    );
    SCROLL_DEPTH_THRESHOLDS.forEach((threshold) => {
      if (progress >= threshold && !trackedDepths.has(threshold)) {
        trackedDepths.add(threshold);
        trackEvent("scroll_depth", {
          scroll_depth: threshold,
        });
      }
    });
  };
  window.addEventListener(
    "scroll",
    () => {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = null;
        onScroll();
      }, 200);
    },
    { passive: true },
  );
  onScroll();
}

// Track key contact actions such as WhatsApp, phone calls, and appointment CTAs.
function initContactAndCtaTracking() {
  $$('a[href*="wa.me"]').forEach((button) => {
    button.addEventListener("click", () => {
      trackEvent("whatsapp_click", {
        label:
          button.getAttribute("aria-label") ||
          button.textContent.trim() ||
          "WhatsApp",
      });
    });
  });

  $$('a[href^="tel:"]').forEach((button) => {
    button.addEventListener("click", () => {
      trackEvent("call_click", {
        label:
          button.getAttribute("aria-label") ||
          button.textContent.trim() ||
          "Call",
      });
    });
  });

  $$("a.btn-primary, a.btn-outline").forEach((button) => {
    const text = button.textContent.trim();
    if (/\b(book|appointment|quote)\b/i.test(text)) {
      button.addEventListener("click", () => {
        trackEvent("appointment_click", {
          cta_label: text,
          link_url: button.href || null,
        });
      });
    }
  });

  $$(".pricing-btn").forEach((button) => {
    button.addEventListener("click", () => {
      const serviceName =
        button
          .closest(".pricing-card")
          ?.querySelector("h3")
          ?.textContent?.trim() || button.textContent.trim();
      trackEvent("service_selected", {
        service_name: serviceName,
        link_url: button.href || null,
      });
    });
  });

  $$(
    'a[href*="instagram.com"], a[href*="facebook.com"], a[href*="twitter.com"], a[href*="linkedin.com"]',
  ).forEach((button) => {
    button.addEventListener("click", () => {
      const url = button.href;
      const provider = /instagram\.com/.test(url)
        ? "instagram"
        : /facebook\.com/.test(url)
          ? "facebook"
          : /twitter\.com/.test(url)
            ? "twitter"
            : /linkedin\.com/.test(url)
              ? "linkedin"
              : "social";
      trackEvent("social_media_click", {
        social_provider: provider,
        social_url: url,
      });
    });
  });
}

// Track when the pricing section appears in the viewport.
function initPricingViewTracking() {
  const pricingSection = document.getElementById("pricing");
  if (!pricingSection || !("IntersectionObserver" in window)) return;

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          trackEvent("pricing_view", {
            section: "pricing",
          });
          obs.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.3 },
  );

  observer.observe(pricingSection);
}

document.addEventListener("DOMContentLoaded", () => {
  initAnalytics();
  initLoader();
  initNavigation();
  initHero();
  initCounters();
  initGallery();
  initTestimonials();
  initFaq();
  initBookingForm();
  initScrollTop();
  initBookingWidgetVisibility();
  setMinimumDate();
  optimizeImages();
  hideDecorativeIcons();
});

function initLoader() {
  const loader = document.getElementById("loader");
  if (!loader) return;
  loader.classList.add("loader");
  loader.querySelector(".loader-ring")?.classList.add("loader-circle");

  const dismiss = () => {
    loader.classList.add("hidden");
    window.setTimeout(() => loader.remove(), 300);
  };

  if (document.readyState === "complete") dismiss();
  else window.addEventListener("load", dismiss, { once: true });
}

function initNavigation() {
  const header = document.getElementById("header");
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".nav-links");
  const scrollTop = document.getElementById("scrollTop");
  if (!header) return;

  const update = () => {
    header.classList.toggle("scrolled", window.scrollY > 40);
    scrollTop?.classList.toggle("show", window.scrollY > 600);
  };
  update();
  window.addEventListener("scroll", update, { passive: true });

  const close = () => {
    nav?.classList.remove("active");
    toggle?.classList.remove("active");
    toggle?.setAttribute("aria-expanded", "false");
    toggle?.setAttribute("aria-label", "Open navigation");
    document.body.classList.remove("menu-open");
  };

  toggle?.addEventListener("click", () => {
    const open = !nav?.classList.contains("active");
    nav?.classList.toggle("active", open);
    toggle.classList.toggle("active", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute(
      "aria-label",
      open ? "Close navigation" : "Open navigation",
    );
    document.body.classList.toggle("menu-open", open);
  });

  $$(".nav-links a").forEach((link) => link.addEventListener("click", close));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
  });
  window.addEventListener(
    "resize",
    () => {
      if (window.innerWidth > 992) close();
    },
    { passive: true },
  );
}

function initHero() {
  const slides = $$(".hero-slider .slide");
  if (slides.length < 2 || prefersReducedMotion) return;
  const loadBackground = (slide) => {
    if (!slide?.dataset.backgroundImage || slide.style.backgroundImage) return;
    slide.style.backgroundImage = `url("${slide.dataset.backgroundImage}")`;
  };
  let current = 0;
  window.setInterval(() => {
    slides[current].classList.remove("active");
    current = (current + 1) % slides.length;
    loadBackground(slides[current]);
    slides[current].classList.add("active");
  }, 6500);
}

function initCounters() {
  const counters = $$(".counter");
  if (!counters.length) return;
  const start = (counter) => {
    const target = Number(counter.dataset.target || 0);
    const decimals = Number.isInteger(target)
      ? 0
      : String(target).split(".")[1].length;
    if (prefersReducedMotion) {
      counter.textContent = target;
      return;
    }
    const startedAt = performance.now();
    const duration = 1200;
    const tick = (now) => {
      const progress = Math.min((now - startedAt) / duration, 1);
      const value = target * (1 - Math.pow(1 - progress, 3));
      counter.textContent = decimals
        ? value.toFixed(decimals)
        : Math.round(value);
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if (!("IntersectionObserver" in window)) {
    counters.forEach(start);
    return;
  }
  const observer = new IntersectionObserver(
    (entries, instance) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          start(entry.target);
          instance.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.35 },
  );
  counters.forEach((counter) => observer.observe(counter));
}

function initGallery() {
  const items = $$(".gallery-item");
  const filters = $$(".filter-btn");
  if (!items.length) return;

  const lightbox = document.createElement("dialog");
  lightbox.className = "gallery-lightbox";
  lightbox.setAttribute("aria-modal", "true");
  lightbox.setAttribute("aria-label", "Gallery image viewer");
  lightbox.innerHTML =
    '<button type="button" class="lightbox-close" aria-label="Close image"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button><button type="button" class="lightbox-prev" aria-label="Previous image"><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button><img alt=""><button type="button" class="lightbox-next" aria-label="Next image"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>';
  document.body.appendChild(lightbox);
  const image = lightbox.querySelector("img");
  const supportsDialog = typeof lightbox.showModal === "function";
  let visible = items;
  let index = 0;

  const display = (nextIndex) => {
    if (!visible.length) return;
    index = (nextIndex + visible.length) % visible.length;
    const source = visible[index].querySelector("img");
    image.src = source.currentSrc || source.src;
    image.alt = source.alt;
  };
  const open = (item) => {
    visible = items.filter((entry) => !entry.hidden);
    index = visible.indexOf(item);
    if (index < 0) return;
    display(index);
    if (supportsDialog) lightbox.showModal();
    else lightbox.classList.add("active");
    // Track when a gallery image is opened in the lightbox.
    trackEvent("gallery_open", {
      gallery_filter: visible[index]?.classList[1] || "all",
      image_alt: image.alt,
      image_url: image.src,
    });
  };
  const close = () => {
    if (supportsDialog && lightbox.open) lightbox.close();
    else lightbox.classList.remove("active");
  };

  items.forEach((item) => {
    const img = item.querySelector("img");
    item.tabIndex = 0;
    item.setAttribute("role", "button");
    item.setAttribute(
      "aria-label",
      `View ${img.alt || "mehndi design"} in full size`,
    );
    item.addEventListener("click", () => open(item));
    item.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        open(item);
      }
    });
  });
  filters.forEach((button) => {
    button.setAttribute("type", "button");
    button.addEventListener("click", () => {
      const filter = button.dataset.filter;
      filters.forEach((entry) => {
        const selected = entry === button;
        entry.classList.toggle("active", selected);
        entry.setAttribute("aria-pressed", String(selected));
      });
      items.forEach((item) => {
        item.hidden = filter !== "all" && !item.classList.contains(filter);
      });
    });
  });
  filters.forEach((button) =>
    button.setAttribute(
      "aria-pressed",
      String(button.classList.contains("active")),
    ),
  );
  lightbox.querySelector(".lightbox-close")?.addEventListener("click", close);
  lightbox
    .querySelector(".lightbox-prev")
    ?.addEventListener("click", () => display(index - 1));
  lightbox
    .querySelector(".lightbox-next")
    ?.addEventListener("click", () => display(index + 1));
  lightbox.addEventListener("click", (event) => {
    if (event.target === lightbox) close();
  });
  document.addEventListener("keydown", (event) => {
    if (
      !(supportsDialog ? lightbox.open : lightbox.classList.contains("active"))
    )
      return;
    if (event.key === "ArrowLeft") display(index - 1);
    if (event.key === "ArrowRight") display(index + 1);
  });
}

function initTestimonials() {
  const cards = $$(".testimonial-card");
  const dots = $$(".testimonial-dots .dot");
  const previous = document.querySelector(".testimonial-arrow.prev");
  const next = document.querySelector(".testimonial-arrow.next");
  if (!cards.length) return;
  let current = cards.findIndex((card) => card.classList.contains("active"));
  if (current < 0) current = 0;
  const show = (index, userTriggered = false) => {
    current = (index + cards.length) % cards.length;
    cards.forEach((card, cardIndex) => {
      const active = cardIndex === current;
      card.classList.toggle("active", active);
      card.setAttribute("aria-hidden", String(!active));
      card.hidden = !active;
    });
    dots.forEach((dot, dotIndex) => {
      dot.classList.toggle("active", dotIndex === current);
      dot.setAttribute("aria-current", dotIndex === current ? "true" : "false");
    });
    if (userTriggered) {
      const currentCard = cards[current];
      const testimonialName =
        currentCard?.querySelector(".client h4")?.textContent?.trim() ||
        `Review ${current + 1}`;
      // Track when the user explicitly views a testimonial using the slider controls.
      trackEvent("testimonial_view", {
        testimonial_index: current + 1,
        testimonial_name: testimonialName,
      });
    }
  };
  previous?.setAttribute("aria-label", "Previous review");
  next?.setAttribute("aria-label", "Next review");
  previous?.setAttribute("type", "button");
  next?.setAttribute("type", "button");
  previous?.addEventListener("click", () => show(current - 1, true));
  next?.addEventListener("click", () => show(current + 1, true));
  dots.forEach((dot, index) => {
    dot.tabIndex = 0;
    dot.setAttribute("role", "button");
    dot.setAttribute("aria-label", `Show review ${index + 1}`);
    dot.addEventListener("click", () => show(index, true));
    dot.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        show(index, true);
      }
    });
  });
  show(current);
}

function initFaq() {
  const items = $$(".faq-item");
  items.forEach((item, index) => {
    const button = item.querySelector(".faq-question");
    const answer = item.querySelector(".faq-answer");
    if (!button || !answer) return;
    const id = `faq-answer-${index + 1}`;
    answer.id = id;
    button.setAttribute("aria-controls", id);
    const setOpen = (open) => {
      item.classList.toggle("active", open);
      button.setAttribute("aria-expanded", String(open));
      answer.style.maxHeight = open ? `${answer.scrollHeight}px` : "0px";
    };
    setOpen(item.classList.contains("active"));
    button.setAttribute("type", "button");
    button.addEventListener("click", () => {
      const shouldOpen = !item.classList.contains("active");
      items.forEach((entry) => {
        const entryButton = entry.querySelector(".faq-question");
        const entryAnswer = entry.querySelector(".faq-answer");
        entry.classList.remove("active");
        entryButton?.setAttribute("aria-expanded", "false");
        if (entryAnswer) entryAnswer.style.maxHeight = "0px";
      });
      if (shouldOpen) {
        setOpen(true);
        trackEvent("faq_expand", {
          question: button.textContent.trim(),
        });
      }
    });
  });
}

function initBookingForm() {
  const form = document.getElementById("bookingForm");
  const status = document.getElementById("bookingStatus");
  const submitButton = document.getElementById("bookingSubmit");
  if (!form || !status || !submitButton) return;
  let isSubmitting = false;
  let formOpenedAt = Date.now();

  const getLastSubmission = () => {
    try {
      return Number(sessionStorage.getItem(BOOKING_LAST_SUBMISSION_KEY) || 0);
    } catch {
      return 0;
    }
  };

  const recordSubmission = () => {
    try {
      sessionStorage.setItem(BOOKING_LAST_SUBMISSION_KEY, String(Date.now()));
    } catch {
      // Storage can be disabled; the in-memory submission guard still applies.
    }
  };

  const cleanText = (value) =>
    String(value)
      .replace(/[\u0000-\u001F\u007F]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  const setStatus = (message, type) => {
    status.textContent = message;
    status.className = `form-status ${type ? `is-${type}` : ""}`;
  };

  const setSubmitting = (submitting) => {
    submitButton.disabled = submitting;
    submitButton.classList.toggle("is-loading", submitting);
    submitButton.setAttribute("aria-busy", String(submitting));
  };

  const validate = () => {
    const fields = $$('input:not([type="checkbox"]), select, textarea', form);
    fields.forEach((field) => field.setCustomValidity(""));

    fields.forEach((field) => {
      if (field.required && !field.value.trim()) {
        field.setCustomValidity("This field is required.");
      }
    });

    const phone = form.elements.phoneNumber;
    const phoneDigits = phone.value.replace(/\D/g, "");
    if (
      phone.value &&
      (!/^[0-9+() -]{8,20}$/.test(phone.value.trim()) ||
        phoneDigits.length < 8 ||
        phoneDigits.length > 15)
    ) {
      phone.setCustomValidity("Enter a valid phone number.");
    }

    const fullName = form.elements.fullName;
    if (
      fullName.value &&
      !/^[\p{L}\p{M} .'-]{2,80}$/u.test(cleanText(fullName.value))
    ) {
      fullName.setCustomValidity("Enter a valid full name.");
    }

    const city = form.elements.city;
    if (
      city.value &&
      !/^[\p{L}\p{M} .'-]{2,80}$/u.test(cleanText(city.value))
    ) {
      city.setCustomValidity("Enter a valid city name.");
    }

    const date = form.elements.eventDate;
    if (date.value && date.value < date.min) {
      date.setCustomValidity("Choose today or a future date.");
    }

    return form.reportValidity();
  };

  $$('input:not([type="checkbox"]), select, textarea', form).forEach(
    (field) => {
      const clearFieldError = () => {
        field.setCustomValidity("");
        if (status.textContent) setStatus("", "");
      };
      field.addEventListener("input", clearFieldError);
      field.addEventListener("change", clearFieldError);
    },
  );

  form.addEventListener("submit", async (event) => {
    console.log("SUBMIT EVENT FIRED");

    event.preventDefault();
    if (isSubmitting) return;
    if (!validate()) {
      setStatus("Please complete every required field correctly.", "error");
      return;
    }

    if (form.elements.botcheck.checked) {
      form.reset();
      setStatus(
        "Thank you. Your appointment request has been received.",
        "success",
      );
      return;
    }

    if (Date.now() - formOpenedAt < BOOKING_MIN_COMPLETION_MS) {
      setStatus(
        "Please take a moment to review your appointment details before submitting.",
        "error",
      );
      return;
    }

    if (Date.now() - getLastSubmission() < BOOKING_RATE_LIMIT_MS) {
      setStatus(
        "Please wait a minute before sending another appointment request.",
        "error",
      );
      return;
    }

    // Track when the appointment booking form is submitted after validation.
    trackEvent("appointment_submit", {
      form_status: "attempt",
      event_type: form.elements.eventType.value || "unknown",
    });

    // Firestore submission does not require FormData.
    console.log("Booking process started...");

    recordSubmission();
    isSubmitting = true;
    setSubmitting(true);
    setStatus("Submitting your appointment request...", "loading");

    try {
      const bookingId =
        "NM-" +
        Date.now() +
        "-" +
        Math.random().toString(36).substring(2, 7).toUpperCase();

      console.log("Writing to Firestore...");

      await addDoc(collection(db, "appointments"), {
        bookingId,

        fullName: cleanText(form.elements.fullName.value),
        phoneNumber: cleanText(form.elements.phoneNumber.value),
        eventType: cleanText(form.elements.eventType.value),
        eventDate: form.elements.eventDate.value,
        address: cleanText(form.elements.address.value),
        city: cleanText(form.elements.city.value),

        message: cleanText(form.elements.message.value || ""),

        status: "Pending",

        createdAt: serverTimestamp(),
      });

      console.log("Firestore write completed.");

      trackEvent("appointment_submit", {
        form_status: "success",
        event_type: form.elements.eventType.value,
      });

      form.reset();
      formOpenedAt = Date.now();

      setStatus(
        "🎉 Thank you! Your appointment request has been submitted successfully. We will contact you shortly.",
        "success",
      );
    } catch (error) {
      console.error("Firestore Error:", error);

      console.error(error);

      setStatus(
        "We couldn't submit your appointment. Please try again.",
        "error",
      );

      trackEvent("appointment_submit", {
        form_status: "error",
        event_type: form.elements.eventType.value || "unknown",
      });

      setStatus(
        "Unable to submit your appointment. Please try again.",
        "error",
      );
    } finally {
      isSubmitting = false;
      setSubmitting(false);
    }
  });
}

function initScrollTop() {
  document.getElementById("scrollTop")?.addEventListener("click", () => {
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  });
}

function initBookingWidgetVisibility() {
  const widget = document.querySelector(".booking-widget");
  const hero = document.querySelector(".hero");
  if (!widget || !hero || !("IntersectionObserver" in window)) return;

  const observer = new IntersectionObserver(
    ([entry]) => {
      widget.classList.toggle("is-hero-hidden", entry.isIntersecting);
    },
    { threshold: 0.15 },
  );

  observer.observe(hero);
}

function setMinimumDate() {
  const date = document.getElementById("eventDate");
  if (!date) return;
  const today = new Date();
  today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
  date.min = today.toISOString().slice(0, 10);
}

function optimizeImages() {
  $$(".gallery-item img, .testimonial-card img").forEach((image) => {
    image.loading = "lazy";
    image.decoding = "async";
    if (!image.alt) {
      const type = image.closest(".gallery-item")?.classList[1] || "mehndi";
      image.alt = `${type[0].toUpperCase()}${type.slice(1)} mehndi design`;
    }
  });
  $$("a[target='_blank']").forEach((link) => {
    link.rel = "noopener noreferrer";
  });
}
