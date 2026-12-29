(function () {
	"use strict";

	const api = window.SmartQueueAPI;

	const banner = document.getElementById("admin-banner");
	const refreshAllBtn = document.getElementById("refresh-all-btn");

	const statTotal = document.getElementById("stat-total");
	const statWaiting = document.getElementById("stat-waiting");
	const statServing = document.getElementById("stat-serving");
	const statServed = document.getElementById("stat-served");

	const searchForm = document.getElementById("search-form");
	const customerInput = document.getElementById("filter-customer");
	const statusSelect = document.getElementById("filter-status");
	const serviceInput = document.getElementById("filter-service");
	const sortSelect = document.getElementById("filter-sort");
	const directionSelect = document.getElementById("filter-direction");
	const sizeSelect = document.getElementById("filter-size");
	const resetBtn = document.getElementById("reset-btn");
	const showAllBtn = document.getElementById("show-all-btn");
	const quickButtons = Array.prototype.slice.call(
		document.querySelectorAll("[data-quick-status]")
	);

	const tbody = document.getElementById("entries-tbody");
	const paginationInfo = document.getElementById("pagination-info");
	const prevPageBtn = document.getElementById("prev-page-btn");
	const nextPageBtn = document.getElementById("next-page-btn");

	let currentPage = 0;
	let unpagedMode = false;

	function syncQuickFilterButtons(activeStatus) {
		quickButtons.forEach(function (btn) {
			if (btn.getAttribute("data-quick-status") === activeStatus) {
				btn.classList.add("active");
			} else {
				btn.classList.remove("active");
			}
		});
	}

	function setEmptyTableMessage(text) {
		tbody.textContent = "";
		const tr = document.createElement("tr");
		const td = document.createElement("td");
		td.colSpan = 7;
		td.className = "empty-cell";
		td.textContent = text;
		tr.appendChild(td);
		tbody.appendChild(tr);
	}

	async function loadStatistics() {
		const res = await api.getStatistics();
		if (!res.ok || !res.data) {
			api.showBanner(banner, "error", res.error || "Failed to load statistics.");
			return;
		}
		statTotal.textContent = String(res.data.total);
		statWaiting.textContent = String(res.data.waiting);
		statServing.textContent = String(res.data.serving);
		statServed.textContent = String(res.data.served);
	}

	async function handleStatusUpdate(entryId, newStatus, counterNumber) {
		api.hideBanner(banner);
		const res = await api.updateEntryStatus(entryId, newStatus, counterNumber);
		if (!res.ok) {
			api.showBanner(banner, res.status === 409 ? "warning" : "error", res.error);
			return;
		}
		const updated = res.data;
		const msg =
			updated.status === "SERVING"
				? "Entry #" + updated.id + " is now SERVING at Counter " + updated.counterNumber + "."
				: "Entry #" + updated.id + " status updated to " + updated.status + ".";
		api.showBanner(banner, "success", msg);
		await Promise.all([loadStatistics(), loadCurrentView()]);
	}

	async function handleDelete(entryId) {
		const confirmed = window.confirm("Delete queue entry #" + entryId + "? This cannot be undone.");
		if (!confirmed) {
			return;
		}
		api.hideBanner(banner);
		const res = await api.deleteEntry(entryId);
		if (!res.ok) {
			api.showBanner(banner, res.status === 404 ? "warning" : "error", res.error);
			return;
		}
		api.showBanner(banner, "success", "Queue entry #" + entryId + " deleted.");
		await Promise.all([loadStatistics(), loadCurrentView()]);
	}

	function buildActionsCell(entry) {
		const td = document.createElement("td");
		const actions = document.createElement("div");
		actions.className = "row-actions";

		if (entry.status === "WAITING") {
			const counterInput = document.createElement("input");
			counterInput.type = "number";
			counterInput.min = "1";
			counterInput.step = "1";
			counterInput.inputMode = "numeric";
			counterInput.placeholder = "Counter #";
			counterInput.className = "inline-counter-input";
			counterInput.setAttribute("aria-label", "Counter number for entry " + entry.id);

			const serveBtn = document.createElement("button");
			serveBtn.type = "button";
			serveBtn.className = "btn btn-primary btn-sm";
			serveBtn.textContent = "Serve";
			serveBtn.addEventListener("click", async function () {
				const check = api.validatePositiveInteger(counterInput.value, "Counter number");
				if (!check.valid) {
					api.showBanner(banner, "error", check.error);
					counterInput.focus();
					return;
				}
				serveBtn.disabled = true;
				await handleStatusUpdate(entry.id, "SERVING", check.value);
				serveBtn.disabled = false;
			});

			actions.appendChild(counterInput);
			actions.appendChild(serveBtn);
		} else if (entry.status === "SERVING") {
			const returnBtn = document.createElement("button");
			returnBtn.type = "button";
			returnBtn.className = "btn btn-secondary btn-sm";
			returnBtn.textContent = "Return to Queue";
			returnBtn.addEventListener("click", async function () {
				returnBtn.disabled = true;
				await handleStatusUpdate(entry.id, "WAITING", null);
				returnBtn.disabled = false;
			});

			const servedBtn = document.createElement("button");
			servedBtn.type = "button";
			servedBtn.className = "btn btn-success btn-sm";
			servedBtn.textContent = "Mark Served";
			servedBtn.addEventListener("click", async function () {
				servedBtn.disabled = true;
				await handleStatusUpdate(entry.id, "SERVED", null);
				servedBtn.disabled = false;
			});

			actions.appendChild(returnBtn);
			actions.appendChild(servedBtn);
		} else if (entry.status === "SERVED") {
			const completed = document.createElement("span");
			completed.className = "completed-label";
			completed.textContent = "Completed";
			actions.appendChild(completed);
		}

		const deleteBtn = document.createElement("button");
		deleteBtn.type = "button";
		deleteBtn.className = "btn btn-danger btn-sm";
		deleteBtn.textContent = "Delete";
		deleteBtn.addEventListener("click", async function () {
			deleteBtn.disabled = true;
			await handleDelete(entry.id);
			deleteBtn.disabled = false;
		});

		actions.appendChild(deleteBtn);
		td.appendChild(actions);
		return td;
	}

	function renderEntries(entries) {
		if (!entries || entries.length === 0) {
			setEmptyTableMessage("No matching queue entries found.");
			return;
		}
		tbody.textContent = "";
		entries.forEach(function (entry) {
			const tr = document.createElement("tr");

			const idTd = document.createElement("td");
			idTd.className = "num-cell";
			idTd.textContent = String(entry.id);

			const nameTd = document.createElement("td");
			nameTd.textContent = entry.customerName;

			const serviceTd = document.createElement("td");
			serviceTd.textContent = entry.serviceName;

			const statusTd = document.createElement("td");
			statusTd.appendChild(api.createStatusBadge(entry.status));

			const counterTd = document.createElement("td");
			counterTd.className = "num-cell";
			counterTd.textContent =
				entry.counterNumber !== null && entry.counterNumber !== undefined
					? "Counter " + entry.counterNumber
					: "—";

			const createdTd = document.createElement("td");
			createdTd.textContent = api.formatDateTime(entry.createdAt);

			tr.appendChild(idTd);
			tr.appendChild(nameTd);
			tr.appendChild(serviceTd);
			tr.appendChild(statusTd);
			tr.appendChild(counterTd);
			tr.appendChild(createdTd);
			tr.appendChild(buildActionsCell(entry));
			tbody.appendChild(tr);
		});
	}

	async function loadPagedEntries() {
		unpagedMode = false;
		const sizeValue = Number(sizeSelect.value);
		if (!Number.isInteger(sizeValue) || sizeValue < 1 || sizeValue > 100) {
			api.showBanner(banner, "error", "Page size must be between 1 and 100.");
			return;
		}

		const params = {
			customerName: customerInput.value.trim(),
			status: statusSelect.value,
			serviceName: serviceInput.value.trim(),
			page: currentPage,
			size: sizeValue,
			sortBy: sortSelect.value,
			direction: directionSelect.value
		};

		syncQuickFilterButtons(params.status);
		setEmptyTableMessage("Loading queue entries...");

		const res = await api.searchEntries(params);
		if (!res.ok || !res.data) {
			setEmptyTableMessage("Unable to load queue entries.");
			api.showBanner(banner, "error", res.error);
			paginationInfo.textContent = "—";
			prevPageBtn.disabled = true;
			nextPageBtn.disabled = true;
			return;
		}

		const pageData = res.data;
		// If deletions leave the current page empty while earlier pages exist, step back.
		if (pageData.content.length === 0 && pageData.number > 0 && pageData.totalElements > 0) {
			currentPage = Math.max(0, pageData.totalPages - 1);
			await loadPagedEntries();
			return;
		}

		renderEntries(pageData.content);
		const displayTotalPages = Math.max(1, pageData.totalPages);
		paginationInfo.textContent =
			"Page " +
			(pageData.number + 1) +
			" of " +
			displayTotalPages +
			" (" +
			pageData.totalElements +
			" total records)";
		prevPageBtn.disabled = pageData.first;
		nextPageBtn.disabled = pageData.last || pageData.totalPages === 0;
	}

	async function loadUnpagedAll() {
		unpagedMode = true;
		api.hideBanner(banner);
		syncQuickFilterButtons("");
		setEmptyTableMessage("Loading all queue entries...");

		const res = await api.getAllEntries();
		if (!res.ok || !Array.isArray(res.data)) {
			setEmptyTableMessage("Unable to load queue entries.");
			api.showBanner(banner, "error", res.error || "Failed to load entries.");
			paginationInfo.textContent = "—";
			prevPageBtn.disabled = true;
			nextPageBtn.disabled = true;
			return;
		}

		renderEntries(res.data);
		paginationInfo.textContent = "Showing all " + res.data.length + " records (unpaged)";
		prevPageBtn.disabled = true;
		nextPageBtn.disabled = true;
	}

	function loadCurrentView() {
		if (unpagedMode) {
			return loadUnpagedAll();
		}
		return loadPagedEntries();
	}

	searchForm.addEventListener("submit", async function (event) {
		event.preventDefault();
		api.hideBanner(banner);
		currentPage = 0;
		await loadPagedEntries();
	});

	resetBtn.addEventListener("click", async function () {
		api.hideBanner(banner);
		customerInput.value = "";
		statusSelect.value = "";
		serviceInput.value = "";
		sortSelect.value = "createdAt";
		directionSelect.value = "desc";
		sizeSelect.value = "10";
		currentPage = 0;
		await loadPagedEntries();
	});

	showAllBtn.addEventListener("click", async function () {
		await loadUnpagedAll();
	});

	quickButtons.forEach(function (btn) {
		btn.addEventListener("click", async function () {
			api.hideBanner(banner);
			statusSelect.value = btn.getAttribute("data-quick-status") || "";
			currentPage = 0;
			await loadPagedEntries();
		});
	});

	prevPageBtn.addEventListener("click", async function () {
		if (currentPage > 0) {
			currentPage -= 1;
			await loadPagedEntries();
		}
	});

	nextPageBtn.addEventListener("click", async function () {
		currentPage += 1;
		await loadPagedEntries();
	});

	refreshAllBtn.addEventListener("click", async function () {
		api.hideBanner(banner);
		await Promise.all([loadStatistics(), loadCurrentView()]);
	});

	loadStatistics();
	loadPagedEntries();
})();
