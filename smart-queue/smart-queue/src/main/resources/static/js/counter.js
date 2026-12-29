(function () {
	"use strict";

	const api = window.SmartQueueAPI;

	const counterInput = document.getElementById("counter-number");
	const checkCounterBtn = document.getElementById("check-counter-btn");
	const callNextBtn = document.getElementById("call-next-btn");
	const completeBtn = document.getElementById("complete-btn");
	const refreshSummaryBtn = document.getElementById("refresh-summary-btn");

	const counterBanner = document.getElementById("counter-banner");
	const counterEmpty = document.getElementById("counter-empty");
	const counterTicket = document.getElementById("counter-ticket");
	const counterTicketLabel = document.getElementById("counter-ticket-label");
	const counterStatusSlot = document.getElementById("counter-status-slot");

	const statWaiting = document.getElementById("counter-stat-waiting");
	const statServing = document.getElementById("counter-stat-serving");
	const statServed = document.getElementById("counter-stat-served");

	function setButtonsDisabled(disabled) {
		checkCounterBtn.disabled = disabled;
		callNextBtn.disabled = disabled;
		completeBtn.disabled = disabled;
	}

	function getValidatedCounterNumber() {
		const check = api.validatePositiveInteger(counterInput.value, "Counter number");
		if (!check.valid) {
			api.showBanner(counterBanner, "error", check.error);
			counterInput.focus();
			return null;
		}
		return check.value;
	}

	function renderIdle(counterNumber) {
		counterTicket.classList.add("hidden");
		counterEmpty.textContent = "";
		const p = document.createElement("p");
		p.textContent = "Counter " + counterNumber + " is currently idle (no customer SERVING).";
		counterEmpty.appendChild(p);
		counterEmpty.classList.remove("hidden");
	}

	function renderTicket(entry, heading) {
		counterEmpty.classList.add("hidden");
		counterTicketLabel.textContent = heading;
		counterStatusSlot.textContent = "";
		counterStatusSlot.appendChild(api.createStatusBadge(entry.status));

		document.getElementById("counter-id").textContent = String(entry.id);
		document.getElementById("counter-customer").textContent = entry.customerName;
		document.getElementById("counter-service").textContent = entry.serviceName;
		document.getElementById("counter-assigned").textContent =
			entry.counterNumber !== null && entry.counterNumber !== undefined
				? "Counter " + entry.counterNumber
				: "—";
		document.getElementById("counter-created").textContent = api.formatDateTime(entry.createdAt);
		counterTicket.classList.remove("hidden");
	}

	async function loadSummary() {
		const res = await api.getStatistics();
		if (!res.ok || !res.data) {
			return;
		}
		statWaiting.textContent = String(res.data.waiting);
		statServing.textContent = String(res.data.serving);
		statServed.textContent = String(res.data.served);
	}

	async function checkCurrentCustomer(counterNumber, silentBanner) {
		const res = await api.getCounterCurrent(counterNumber);
		if (!res.ok) {
			if (!silentBanner) {
				api.showBanner(counterBanner, "error", res.error);
			}
			return;
		}
		if (res.status === 204 || !res.data) {
			renderIdle(counterNumber);
			if (!silentBanner) {
				api.showBanner(
					counterBanner,
					"info",
					"Counter " + counterNumber + " is idle. No customer is currently serving."
				);
			}
			return;
		}
		renderTicket(res.data, "Counter " + counterNumber + " — Serving");
		if (!silentBanner) {
			api.showBanner(
				counterBanner,
				"info",
				"Counter " + counterNumber + " is currently serving ticket #" + res.data.id + "."
			);
		}
	}

	checkCounterBtn.addEventListener("click", async function () {
		api.hideBanner(counterBanner);
		const counterNumber = getValidatedCounterNumber();
		if (counterNumber === null) {
			return;
		}
		setButtonsDisabled(true);
		await checkCurrentCustomer(counterNumber, false);
		await loadSummary();
		setButtonsDisabled(false);
	});

	callNextBtn.addEventListener("click", async function () {
		api.hideBanner(counterBanner);
		const counterNumber = getValidatedCounterNumber();
		if (counterNumber === null) {
			return;
		}
		setButtonsDisabled(true);
		const res = await api.callNext(counterNumber);

		if (res.ok && res.status === 204) {
			renderIdle(counterNumber);
			api.showBanner(counterBanner, "info", "No customers are currently waiting in the queue.");
		} else if (res.ok && res.data) {
			renderTicket(res.data, "Counter " + counterNumber + " — Serving");
			api.showBanner(
				counterBanner,
				"success",
				"Called ticket #" + res.data.id + " (" + res.data.customerName + ") to Counter " + counterNumber + "."
			);
		} else if (res.status === 409) {
			api.showBanner(counterBanner, "warning", res.error);
			await checkCurrentCustomer(counterNumber, true);
		} else {
			api.showBanner(counterBanner, "error", res.error);
		}

		await loadSummary();
		setButtonsDisabled(false);
	});

	completeBtn.addEventListener("click", async function () {
		api.hideBanner(counterBanner);
		const counterNumber = getValidatedCounterNumber();
		if (counterNumber === null) {
			return;
		}
		setButtonsDisabled(true);
		const res = await api.completeCounter(counterNumber);

		if (res.ok && res.data) {
			renderTicket(res.data, "Counter " + counterNumber + " — Completed");
			api.showBanner(
				counterBanner,
				"success",
				"Completed ticket #" + res.data.id + " (" + res.data.customerName + "). Counter " + counterNumber + " is now available."
			);
		} else if (res.status === 404) {
			renderIdle(counterNumber);
			api.showBanner(counterBanner, "warning", res.error);
		} else {
			api.showBanner(counterBanner, "error", res.error);
		}

		await loadSummary();
		setButtonsDisabled(false);
	});

	refreshSummaryBtn.addEventListener("click", async function () {
		await loadSummary();
	});

	loadSummary();
})();
