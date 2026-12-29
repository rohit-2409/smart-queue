(function () {
	"use strict";

	const api = window.SmartQueueAPI;

	const registerForm = document.getElementById("register-form");
	const customerNameInput = document.getElementById("customer-name");
	const serviceNameInput = document.getElementById("service-name");
	const registerBtn = document.getElementById("register-btn");
	const registerBanner = document.getElementById("register-banner");
	const registeredTicket = document.getElementById("registered-ticket");

	const lookupForm = document.getElementById("lookup-form");
	const ticketIdInput = document.getElementById("ticket-id");
	const lookupBtn = document.getElementById("lookup-btn");
	const refreshTicketBtn = document.getElementById("refresh-ticket-btn");
	const lookupBanner = document.getElementById("lookup-banner");
	const lookupResult = document.getElementById("lookup-result");
	const lookupNote = document.getElementById("lookup-note");

	let lastLookupId = null;

	function setBadge(slotId, status) {
		const slot = document.getElementById(slotId);
		slot.textContent = "";
		slot.appendChild(api.createStatusBadge(status));
	}

	function renderRegisteredTicket(entry) {
		document.getElementById("reg-id").textContent = String(entry.id);
		document.getElementById("reg-name").textContent = entry.customerName;
		document.getElementById("reg-service").textContent = entry.serviceName;
		document.getElementById("reg-counter").textContent =
			entry.counterNumber !== null && entry.counterNumber !== undefined
				? "Counter " + entry.counterNumber
				: "Not assigned yet";
		document.getElementById("reg-created").textContent = api.formatDateTime(entry.createdAt);
		setBadge("reg-status-slot", entry.status);
		registeredTicket.classList.remove("hidden");
	}

	function renderLookupTicket(entry) {
		document.getElementById("lookup-id").textContent = String(entry.id);
		document.getElementById("lookup-name").textContent = entry.customerName;
		document.getElementById("lookup-service").textContent = entry.serviceName;
		document.getElementById("lookup-counter").textContent =
			entry.counterNumber !== null && entry.counterNumber !== undefined
				? "Counter " + entry.counterNumber
				: "Not assigned yet";
		document.getElementById("lookup-created").textContent = api.formatDateTime(entry.createdAt);
		setBadge("lookup-status-slot", entry.status);

		if (entry.status === "SERVING" && entry.counterNumber !== null) {
			lookupNote.textContent = "Please proceed to Counter " + entry.counterNumber + ".";
			lookupNote.classList.remove("hidden");
		} else if (entry.status === "SERVED") {
			lookupNote.textContent =
				entry.counterNumber !== null
					? "This ticket has been served at Counter " + entry.counterNumber + "."
					: "This ticket has been served.";
			lookupNote.classList.remove("hidden");
		} else {
			lookupNote.textContent =
				"Position is estimated from createdAt order via /api/queue/search (ties may differ slightly from server assignment order).";
			lookupNote.classList.remove("hidden");
		}

		lookupResult.classList.remove("hidden");
		refreshTicketBtn.classList.remove("hidden");
	}

	async function updatePositionRow(entry, rowId, valueId) {
		const row = document.getElementById(rowId);
		const value = document.getElementById(valueId);
		if (entry.status !== "WAITING") {
			row.classList.add("hidden");
			value.textContent = "—";
			return;
		}
		const estimate = await api.estimateWaitingPosition(entry.id);
		if (!estimate) {
			row.classList.add("hidden");
			return;
		}
		value.textContent = "#" + estimate.position + " of " + estimate.totalWaiting + " waiting";
		row.classList.remove("hidden");
	}

	registerForm.addEventListener("submit", async function (event) {
		event.preventDefault();
		api.hideBanner(registerBanner);

		const customerName = customerNameInput.value.trim();
		const serviceName = serviceNameInput.value.trim();

		if (!customerName) {
			api.showBanner(registerBanner, "error", "Customer name is required.");
			customerNameInput.focus();
			return;
		}
		if (!serviceName) {
			api.showBanner(registerBanner, "error", "Service name is required.");
			serviceNameInput.focus();
			return;
		}

		registerBtn.disabled = true;
		const res = await api.createEntry(customerName, serviceName);
		registerBtn.disabled = false;

		if (!res.ok) {
			api.showBanner(registerBanner, "error", res.error);
			return;
		}

		const entry = res.data;
		api.showBanner(registerBanner, "success", "Registered successfully. Your queue ID is " + entry.id + ".");
		renderRegisteredTicket(entry);
		registerForm.reset();

		lastLookupId = entry.id;
		ticketIdInput.value = String(entry.id);
		refreshTicketBtn.classList.remove("hidden");

		await updatePositionRow(entry, "reg-position-row", "reg-position");
	});

	async function runLookup(id) {
		api.hideBanner(lookupBanner);
		lookupBtn.disabled = true;
		refreshTicketBtn.disabled = true;

		const res = await api.getEntryById(id);

		lookupBtn.disabled = false;
		refreshTicketBtn.disabled = false;

		if (!res.ok) {
			lookupResult.classList.add("hidden");
			api.showBanner(lookupBanner, res.status === 404 ? "warning" : "error", res.error);
			return;
		}

		lastLookupId = res.data.id;
		renderLookupTicket(res.data);
		await updatePositionRow(res.data, "lookup-position-row", "lookup-position");
	}

	lookupForm.addEventListener("submit", async function (event) {
		event.preventDefault();
		const check = api.validatePositiveInteger(ticketIdInput.value, "Queue ID");
		if (!check.valid) {
			lookupResult.classList.add("hidden");
			api.showBanner(lookupBanner, "error", check.error);
			ticketIdInput.focus();
			return;
		}
		await runLookup(check.value);
	});

	refreshTicketBtn.addEventListener("click", async function () {
		if (lastLookupId === null) {
			return;
		}
		await runLookup(lastLookupId);
	});
})();
