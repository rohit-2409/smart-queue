package smart_queue.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import smart_queue.dto.QueueEntryRequest;
import smart_queue.dto.QueueStatisticsResponse;
import smart_queue.dto.QueueStatusRequest;
import smart_queue.entity.QueueEntry;
import smart_queue.exception.ResourceNotFoundException;
import smart_queue.service.QueueEntryService;

@RestController
@RequestMapping("/api/queue")
public class QueueEntryController {

	private final QueueEntryService queueEntryService;

	public QueueEntryController(QueueEntryService queueEntryService) {
		this.queueEntryService = queueEntryService;
	}

	@PostMapping
	public ResponseEntity<QueueEntry> createQueueEntry(@Valid @RequestBody QueueEntryRequest request) {
		QueueEntry entryToSave = new QueueEntry(
				request.getCustomerName(),
				request.getServiceName());
		QueueEntry savedEntry = queueEntryService.createQueueEntry(entryToSave);
		return ResponseEntity.status(HttpStatus.CREATED).body(savedEntry);
	}

	@GetMapping
	public ResponseEntity<List<QueueEntry>> getAllQueueEntries() {
		List<QueueEntry> entries = queueEntryService.getAllQueueEntries();
		return ResponseEntity.ok(entries);
	}

	@GetMapping("/statistics")
	public ResponseEntity<QueueStatisticsResponse> getQueueStatistics() {
		QueueStatisticsResponse statistics = queueEntryService.getQueueStatistics();
		return ResponseEntity.ok(statistics);
	}

	@GetMapping("/search")
	public ResponseEntity<Page<QueueEntry>> searchQueueEntries(
			@RequestParam(required = false) @Pattern(regexp = "(?s).*\\S.*", message = "Customer name must not be blank") String customerName,
			@RequestParam(required = false) @Pattern(regexp = "WAITING|SERVING|SERVED", message = "Status must be one of: WAITING, SERVING, SERVED") String status,
			@RequestParam(required = false) @Pattern(regexp = "(?s).*\\S.*", message = "Service name must not be blank") String serviceName,
			@RequestParam(defaultValue = "0") @Min(value = 0, message = "Page must be greater than or equal to 0") int page,
			@RequestParam(defaultValue = "10") @Min(value = 1, message = "Size must be at least 1") @Max(value = 100, message = "Size must not exceed 100") int size,
			@RequestParam(defaultValue = "createdAt") @Pattern(regexp = "id|customerName|serviceName|status|counterNumber|createdAt", message = "Invalid sort field") String sortBy,
			@RequestParam(defaultValue = "desc") @Pattern(regexp = "(?i)asc|desc", message = "Direction must be 'asc' or 'desc'") String direction) {
		Page<QueueEntry> entries = queueEntryService.searchQueueEntries(
				customerName, status, serviceName, page, size, sortBy, direction);
		return ResponseEntity.ok(entries);
	}

	@GetMapping("/{id}")
	public ResponseEntity<QueueEntry> getQueueEntryById(@PathVariable Long id) {
		Optional<QueueEntry> entry = queueEntryService.getQueueEntryById(id);
		if (entry.isPresent()) {
			return ResponseEntity.ok(entry.get());
		}
		throw new ResourceNotFoundException("Queue entry not found with id: " + id);
	}

	@PutMapping("/{id}/status")
	public ResponseEntity<QueueEntry> updateQueueEntryStatus(
			@PathVariable Long id,
			@Valid @RequestBody QueueStatusRequest request) {
		QueueEntry updatedEntry = queueEntryService.updateQueueEntryStatus(
				id, request.getStatus(), request.getCounterNumber());
		return ResponseEntity.ok(updatedEntry);
	}

	@PutMapping("/next")
	public ResponseEntity<QueueEntry> callNextCustomer(
			@RequestParam @Positive(message = "Counter number must be a positive integer") Integer counterNumber) {
		Optional<QueueEntry> nextEntry = queueEntryService.callNextCustomer(counterNumber);
		if (nextEntry.isPresent()) {
			return ResponseEntity.ok(nextEntry.get());
		}
		return ResponseEntity.noContent().build();
	}

	@GetMapping("/counter/{counterNumber}")
	public ResponseEntity<QueueEntry> getCurrentCustomerByCounter(
			@PathVariable @Positive(message = "Counter number must be a positive integer") Integer counterNumber) {
		Optional<QueueEntry> currentEntry = queueEntryService.getCurrentCustomerByCounter(counterNumber);
		if (currentEntry.isPresent()) {
			return ResponseEntity.ok(currentEntry.get());
		}
		return ResponseEntity.noContent().build();
	}

	@PutMapping("/counter/{counterNumber}/complete")
	public ResponseEntity<QueueEntry> completeCurrentCustomerByCounter(
			@PathVariable @Positive(message = "Counter number must be a positive integer") Integer counterNumber) {
		QueueEntry updatedEntry = queueEntryService.completeCurrentCustomerByCounter(counterNumber);
		return ResponseEntity.ok(updatedEntry);
	}

	@DeleteMapping("/{id}")
	public ResponseEntity<Void> deleteQueueEntry(@PathVariable Long id) {
		Optional<QueueEntry> existingEntry = queueEntryService.getQueueEntryById(id);
		if (existingEntry.isPresent()) {
			queueEntryService.deleteQueueEntry(id);
			return ResponseEntity.noContent().build();
		}
		throw new ResourceNotFoundException("Queue entry not found with id: " + id);
	}

}
