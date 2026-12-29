(function () {
	"use strict";

	const BASE_URL = "/api/queue";

	async function request(path, options) {
		const opts = options || {};
		const headers = { Accept: "application/json" };
		const fetchOptions = {
			method: opts.method || "GET",
			headers: headers
		};

		if (opts.body !== undefined) {
			headers["Content-Type"] = "application/json";
			fetchOptions.body = JSON.stringify(opts.body);
		}

		let response;
		try {
			response = await fetch(BASE_URL + path, fetchOptions);
		} catch (networkError) {
			return {
				ok: false,
				status: 0,
				data: null,
				error: "Unable to reach the server. Confirm the backend is running."
			};
		}

		// Handle HTTP 204 explicitly without calling response.json().
		if (response.status === 204) {
			return { ok: true, status: 204, data: null, error: null };
		}

		let data = null;
		const contentType = response.headers.get("content-type") || "";
		if (contentType.includes("application/json")) {
			const text = await response.text();
			if (text) {
				try {
					data = JSON.parse(text);
				} catch (parseError) {
					data = null;
				}
			}
		}

		if (!response.ok) {
			// Supports both custom ErrorResponse ({ message, status, timestamp })
			// and Spring Boot default error bodies ({ timestamp, status, error, path }).
			const message =
				(data && (data.message || data.error)) ||
				"Request failed (HTTP " + response.status + ").";
			return { ok: false, status: response.status, data: data, error: message };
		}

		return { ok: true, status: response.status, data: data, error: null };
	}

	function createEntry(customerName, serviceName) {
		return request("", {
			method: "POST",
			body: {
				customerName: customerName,
				serviceName: serviceName
			}
		});
	}

	function getAllEntries() {
		return request("", { method: "GET" });
	}

	function getEntryById(id) {
		return request("/" + encodeURIComponent(id), { method: "GET" });
	}

	function getStatistics() {
		return request("/statistics", { method: "GET" });
	}

	function searchEntries(params) {
		const query = new URLSearchParams();
		if (params.customerName) {
			query.set("customerName", params.customerName);
		}
		if (params.status) {
			query.set("status", params.status);
		}
		if (params.serviceName) {
			query.set("serviceName", params.serviceName);
		}
		if (params.page !== undefined && params.page !== null) {
			query.set("page", String(params.page));
		}
		if (params.size !== undefined && params.size !== null) {
			query.set("size", String(params.size));
		}
		if (params.sortBy) {
			query.set("sortBy", params.sortBy);
		}
		if (params.direction) {
			query.set("direction", params.direction);
		}
		const qs = query.toString();
		return request(qs ? "/search?" + qs : "/search", { method: "GET" });
	}

	function updateEntryStatus(id, status, counterNumber) {
		const body = { status: status };
		if (status === "SERVING" && counterNumber !== undefined && counterNumber !== null) {
			body.counterNumber = counterNumber;
		}
		return request("/" + encodeURIComponent(id) + "/status", {
			method: "PUT",
			body: body
		});
	}

	function callNext(counterNumber) {
		const query = new URLSearchParams({ counterNumber: String(counterNumber) });
		return request("/next?" + query.toString(), { method: "PUT" });
	}

	function getCounterCurrent(counterNumber) {
		return request("/counter/" + encodeURIComponent(counterNumber), { method: "GET" });
	}

	function completeCounter(counterNumber) {
		return request("/counter/" + encodeURIComponent(counterNumber) + "/complete", {
			method: "PUT"
		});
	}

	function deleteEntry(id) {
		return request("/" + encodeURIComponent(id), { method: "DELETE" });
	}

	async function estimateWaitingPosition(entryId) {
		const pageSize = 100;
		const maxPages = 10;
		let position = 0;

		for (let page = 0; page < maxPages; page++) {
			const res = await searchEntries({
				status: "WAITING",
				sortBy: "createdAt",
				direction: "asc",
				page: page,
				size: pageSize
			});
			if (!res.ok || !res.data || !Array.isArray(res.data.content)) {
				return null;
			}
			for (let i = 0; i < res.data.content.length; i++) {
				position += 1;
				if (res.data.content[i].id === entryId) {
					return {
						position: position,
						totalWaiting: res.data.totalElements
					};
				}
			}
			if (res.data.last) {
				break;
			}
		}
		return null;
	}

	function validatePositiveInteger(rawValue, label) {
		const text = String(rawValue === null || rawValue === undefined ? "" : rawValue).trim();
		if (!text) {
			return { valid: false, value: null, error: label + " is required." };
		}
		if (!/^\d+$/.test(text)) {
			return { valid: false, value: null, error: label + " must be a positive integer." };
		}
		const num = Number(text);
		if (!Number.isSafeInteger(num) || num <= 0) {
			return { valid: false, value: null, error: label + " must be a positive integer." };
		}
		return { valid: true, value: num, error: null };
	}

	function formatDateTime(isoString) {
		if (!isoString) {
			return "—";
		}
		const date = new Date(isoString);
		if (Number.isNaN(date.getTime())) {
			return String(isoString);
		}
		return date.toLocaleString();
	}

	function createStatusBadge(status) {
		const badge = document.createElement("span");
		const safeStatus = String(status || "");
		let modifier = "";
		if (safeStatus === "WAITING") {
			modifier = "badge-waiting";
		} else if (safeStatus === "SERVING") {
			modifier = "badge-serving";
		} else if (safeStatus === "SERVED") {
			modifier = "badge-served";
		}
		badge.className = "status-badge " + modifier;
		badge.textContent = safeStatus;
		return badge;
	}

	function showBanner(element, type, message) {
		if (!element) {
			return;
		}
		element.className = "banner banner-" + type;
		element.textContent = message;
	}

	function hideBanner(element) {
		if (!element) {
			return;
		}
		element.className = "banner hidden";
		element.textContent = "";
	}

	window.SmartQueueAPI = {
		BASE_URL: BASE_URL,
		createEntry: createEntry,
		getAllEntries: getAllEntries,
		getEntryById: getEntryById,
		getStatistics: getStatistics,
		searchEntries: searchEntries,
		updateEntryStatus: updateEntryStatus,
		callNext: callNext,
		getCounterCurrent: getCounterCurrent,
		completeCounter: completeCounter,
		deleteEntry: deleteEntry,
		estimateWaitingPosition: estimateWaitingPosition,
		validatePositiveInteger: validatePositiveInteger,
		formatDateTime: formatDateTime,
		createStatusBadge: createStatusBadge,
		showBanner: showBanner,
		hideBanner: hideBanner
	};
})();
