"use client";

import { useEffect } from "react";
import { initializeProjectCards } from "@/lib/project-card-runtime";
import { runtimeText, projectDetails, projectModalMarkup } from "@/lib/runtime-content";

export function LegacyInteractions() {
  useEffect(() => {
    initializeProjectCards();
    const carousels = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".intex-projects-page .project-carousel-wrap, .admin-live-gallery .admin-live-gallery-grid, .team-carousel",
      ),
    );

    const cleanups = carousels.map((carousel) => {
      const frame = document.createElement("div");
      frame.className = "project-carousel-frame";
      carousel.before(frame);
      frame.appendChild(carousel);

      const cardCount = carousel.querySelectorAll(".col-xl-4, .col-xl-3, .admin-live-gallery-card").length;
      const previousButton = cardCount > 1 ? document.createElement("button") : null;
      const nextButton = cardCount > 1 ? document.createElement("button") : null;
      if (previousButton && nextButton) {
        const controls = document.createElement("div");
        controls.className = "project-carousel-controls";
        previousButton.type = "button";
        previousButton.className = "project-carousel-next project-carousel-previous";
        previousButton.setAttribute("aria-label", runtimeText("previousItems"));
        previousButton.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 12H5M11 6l-6 6 6 6" /></svg>';
        nextButton.type = "button";
        nextButton.className = "project-carousel-next";
        nextButton.setAttribute("aria-label", runtimeText("nextItems"));
        nextButton.innerHTML = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6" /></svg>';
        controls.append(previousButton, nextButton);
        frame.appendChild(controls);
      }

      let pointerId: number | null = null;
      let startX = 0;
      let startY = 0;
      let startScroll = 0;
      let dragged = false;

      const stopDragging = () => {
        if (pointerId !== null) {
          try {
            carousel.releasePointerCapture(pointerId);
          } catch (_e) {
            // ignore if not captured
          }
        }
        pointerId = null;
        dragged = false;
        carousel.classList.remove("is-dragging");
      };

      const onPointerDown = (event: PointerEvent) => {
        if (event.pointerType !== "mouse" || event.button !== 0) return;
        pointerId = event.pointerId;
        startX = event.clientX;
        startY = event.clientY;
        startScroll = carousel.scrollLeft;
        dragged = false;
        carousel.classList.remove("is-dragging");
      };

      const onPointerMove = (event: PointerEvent) => {
        if (event.pointerId !== pointerId) return;
        const distanceX = event.clientX - startX;
        const distanceY = event.clientY - startY;

        if (!dragged && Math.abs(distanceX) < 8 && Math.abs(distanceY) < 8) {
          return;
        }

        if (!dragged && Math.abs(distanceX) <= Math.abs(distanceY)) {
          return;
        }

        if (!dragged) {
          dragged = true;
          try {
            carousel.setPointerCapture(event.pointerId);
          } catch (_e) {
            // fallback if capture unsupported
          }
          carousel.classList.add("is-dragging");
        }

        event.preventDefault();
        carousel.scrollLeft = startScroll - distanceX;
      };

      const onClick = (event: MouseEvent) => {
        if (dragged) {
          event.preventDefault();
          event.stopPropagation();
          dragged = false;
        }
      };

      const onNextClick = () => {
        carousel.scrollBy({ left: Math.max(carousel.clientWidth * 0.82, 280), behavior: "smooth" });
      };

      const onPreviousClick = () => {
        carousel.scrollBy({ left: -Math.max(carousel.clientWidth * 0.82, 280), behavior: "smooth" });
      };

      carousel.addEventListener("pointerdown", onPointerDown);
      carousel.addEventListener("pointermove", onPointerMove);
      carousel.addEventListener("pointerup", stopDragging);
      carousel.addEventListener("pointercancel", stopDragging);
      carousel.addEventListener("lostpointercapture", stopDragging);
      carousel.addEventListener("click", onClick, true);
      previousButton?.addEventListener("click", onPreviousClick);
      nextButton?.addEventListener("click", onNextClick);
      window.addEventListener("blur", stopDragging);

      return () => {
        carousel.removeEventListener("pointerdown", onPointerDown);
        carousel.removeEventListener("pointermove", onPointerMove);
        carousel.removeEventListener("pointerup", stopDragging);
        carousel.removeEventListener("pointercancel", stopDragging);
        carousel.removeEventListener("lostpointercapture", stopDragging);
        carousel.removeEventListener("click", onClick, true);
        previousButton?.removeEventListener("click", onPreviousClick);
        nextButton?.removeEventListener("click", onNextClick);
        window.removeEventListener("blur", stopDragging);
        frame.replaceWith(carousel);
      };
    });

    const projectSelector = ".project-item, [data-project-trigger], .admin-completed-project";

    const ensureProjectModal = (): HTMLElement => {
      let modal = document.getElementById("projectDetailsModal");
      if (!modal) {
        modal = document.createElement("div");
        modal.className = "project-modal";
        modal.id = "projectDetailsModal";
        modal.setAttribute("role", "dialog");
        modal.setAttribute("aria-modal", "true");
        modal.setAttribute("aria-labelledby", "projectModalTitle");
        modal.hidden = true;
      }
      modal.innerHTML = (document.getElementById("project-modal-template") as HTMLTemplateElement | null)?.innerHTML || projectModalMarkup;

      // Detach from any parent transform/stacking context and attach to document.body
      if (modal.parentElement !== document.body) {
        document.body.appendChild(modal);
      }
      return modal;
    };


    const openProjectModal = (card: HTMLElement) => {
      const modal = ensureProjectModal();
      if (!modal) return;

      const titleElement = card.querySelector<HTMLElement>(".project-item-content h2 a") ||
                           card.querySelector<HTMLElement>(".project-item-content h2") ||
                           card.querySelector<HTMLElement>("h2") ||
                           card.querySelector<HTMLElement>("h3");
      const title = titleElement?.textContent?.trim() ||
                    card.dataset.projectTitle ||
                    card.querySelector("img")?.alt?.trim() ||
                    runtimeText("projectTitle");

      const facts = Array.from(card.querySelectorAll(".project-item-content li, .project-meta li, .meta span"))
        .map((item) => item.textContent?.trim())
        .filter(Boolean) as string[];

      const rawImages = Array.from(card.querySelectorAll<HTMLImageElement>("img"))
        .map((image) => image.currentSrc || image.src || image.getAttribute("src") || "")
        .filter((src, index, all) => src && all.indexOf(src) === index && !src.includes("icon-"));

      const defaultDetail = projectDetails[title] || {};
      const detailKey = (name: string, fallback = "") => runtimeText(`project:${title}:${name}`, fallback);
      const description = card.dataset.projectDescription ||
                          detailKey("description", defaultDetail.description) || runtimeText("projectDescription").replaceAll("{title}", title);
      const scope = detailKey("scope", defaultDetail.scope) || (facts.length > 1 ? runtimeText("scopeFormat").replaceAll("{sector}", facts[0]).replaceAll("{details}", facts.slice(1).join(" • ")) : runtimeText("projectScope"));
      const delivery = detailKey("delivery", defaultDetail.delivery) || runtimeText("projectDelivery");

      const modalTitle = modal.querySelector<HTMLElement>("#projectModalTitle");
      const modalStatus = modal.querySelector<HTMLElement>("#projectModalStatus");
      const modalDescription = modal.querySelector<HTMLElement>("#projectModalDescription");
      const modalFacts = modal.querySelector<HTMLElement>("#projectModalFacts");
      const modalScope = modal.querySelector<HTMLElement>("#projectModalScope");
      const modalDelivery = modal.querySelector<HTMLElement>("#projectModalDelivery");
      const modalImages = modal.querySelector<HTMLElement>("#projectModalImages");

      if (modalTitle) modalTitle.textContent = title;
      if (modalStatus) modalStatus.textContent = facts[0] || runtimeText("projectStatus");
      if (modalDescription) modalDescription.textContent = description;
      if (modalScope) modalScope.textContent = scope;
      if (modalDelivery) modalDelivery.textContent = delivery;

      if (modalFacts) {
        modalFacts.innerHTML = "";
        const factList = facts.length > 0 ? facts : runtimeText("projectFacts").split("|").map((item) => item.trim());
        factList.forEach((fact) => {
          const span = document.createElement("span");
          span.textContent = fact;
          modalFacts.appendChild(span);
        });
      }

      if (modalImages) {
        modalImages.innerHTML = "";
        const displayImages = rawImages.length > 0 ? rawImages : [runtimeText("projectImage")];
        displayImages.forEach((src) => {
          const img = document.createElement("img");
          img.src = src;
          img.alt = title;
          modalImages.appendChild(img);
        });
      }

      modal.hidden = false;
      modal.removeAttribute("hidden");
      modal.style.display = "flex";
      modal.style.position = "fixed";
      modal.style.inset = "0";
      modal.style.zIndex = "999999";
      document.body.classList.add("project-modal-open");
      document.body.style.overflow = "hidden";
      modal.scrollTop = 0;
      const dialog = modal.querySelector<HTMLElement>(".project-modal-dialog");
      if (dialog) dialog.scrollTop = 0;
    };

    const closeProjectModal = () => {
      const modal = document.getElementById("projectDetailsModal");
      if (!modal) return;
      modal.hidden = true;
      modal.setAttribute("hidden", "");
      modal.style.display = "none";
      document.body.classList.remove("project-modal-open");
      document.body.style.overflow = "";
    };

    const onProjectClick = (event: MouseEvent) => {
      const close = (event.target as Element).closest("[data-project-close]");
      if (close) {
        event.preventDefault();
        event.stopPropagation();
        closeProjectModal();
        return;
      }

      const trigger = (event.target as Element).closest<HTMLElement>(projectSelector);
      const card = trigger?.closest<HTMLElement>(".project-item, .admin-completed-project") || trigger;
      if (!card) return;

      event.preventDefault();
      event.stopPropagation();
      openProjectModal(card);
    };

    const onProjectKeydown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeProjectModal();
      const target = event.target as Element;
      if ((event.key === "Enter" || event.key === " ") && target.closest(projectSelector)) {
        event.preventDefault();
        const trigger = target.closest<HTMLElement>(projectSelector)!;
        openProjectModal(trigger.closest<HTMLElement>(".project-item, .admin-completed-project") || trigger);
      }
    };

    document.addEventListener("click", onProjectClick, true);
    document.addEventListener("keydown", onProjectKeydown, true);

    const careerButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-career-role]"));
    const onCareerClick = (event: Event) => {
      const button = event.currentTarget as HTMLButtonElement;
      const role = button.dataset.careerRole;
      if (!role) return;
      careerButtons.forEach((item) => {
        const active = item === button;
        item.classList.toggle("active", active);
        item.setAttribute("aria-selected", String(active));
      });
      document.querySelectorAll<HTMLElement>("[data-career-detail]").forEach((panel) => {
        const active = panel.dataset.careerDetail === role;
        panel.classList.toggle("active", active);
        panel.hidden = !active;
      });
    };
    careerButtons.forEach((button) => button.addEventListener("click", onCareerClick));

    const form = document.getElementById("contactForm") as HTMLFormElement | null;
    let submitting = false;
    const submitInquiry = async (event: Event) => {
      event.preventDefault();
      if (!form || submitting || !form.reportValidity()) return;
      submitting = true;
      const message = document.getElementById("msgSubmit");
      try {
        const response = await fetch("/api/inquiries", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(Object.fromEntries(new FormData(form).entries())),
        });
        if (!response.ok) throw new Error(runtimeText("contactError"));
        form.reset();
        if (message) message.textContent = runtimeText("contactSuccess");
      } catch (error) {
        if (message) message.textContent = (error as Error).message || "Unable to send your message.";
      } finally {
        message?.classList.remove("hidden");
        submitting = false;
      }
    };
    form?.addEventListener("submit", submitInquiry);

    return () => {
      cleanups.forEach((cleanup) => cleanup());
      document.removeEventListener("click", onProjectClick, true);
      document.removeEventListener("keydown", onProjectKeydown, true);
      careerButtons.forEach((button) => button.removeEventListener("click", onCareerClick));
      form?.removeEventListener("submit", submitInquiry);
      document.body.classList.remove("project-modal-open");
      document.body.style.overflow = "";
      document.getElementById("projectDetailsModal")?.remove();
    };
  }, []);

  return null;
}
