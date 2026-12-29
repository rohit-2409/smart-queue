package smart_queue.service;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.datasource.DataSourceUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import smart_queue.dto.QueueStatisticsResponse;
import smart_queue.entity.QueueEntry;
import smart_queue.exception.CounterBusyException;
import smart_queue.exception.InvalidStatusTransitionException;
import smart_queue.exception.ResourceNotFoundException;
import smart_queue.repository.QueueEntryRepository;

@Service
public class QueueEntryServiceImpl implements QueueEntryService {

	private static final Logger LOGGER = LoggerFactory.getLogger(QueueEntryServiceImpl.class);
	private static final int COUNTER_LOCK_TIMEOUT_SECONDS = 10;
	private static final Set<String> VALID_STATUSES = Set.of("WAITING", "SERVING", "SERVED");
	private static final Set<String> VALID_SORT_FIELDS = Set.of(
			"id", "customerName", "serviceName", "status", "counterNumber", "createdAt");

	private final QueueEntryRepository queueEntryRepository;
	private final DataSource dataSource;

	public QueueEntryServiceImpl(QueueEntryRepository queueEntryRepository, DataSource dataSource) {
		this.queueEntryRepository = queueEntryRepository;
		this.dataSource = dataSource;
	}

	@Override
	public QueueEntry createQueueEntry(QueueEntry queueEntry) {
		return queueEntryRepository.save(queueEntry);
	}

	@Override
	public List<QueueEntry> getAllQueueEntries() {
		return queueEntryRepository.findAll();
	}

	@Override
	public Optional<QueueEntry> getQueueEntryById(Long id) {
		return queueEntryRepository.findById(id);
	}

	@Override
	@Transactional
	public QueueEntry updateQueueEntryStatus(Long id, String status) {
		return updateQueueEntryStatus(id, status, null);
	}

	@Override
	@Transactional
	public QueueEntry updateQueueEntryStatus(Long id, String status, Integer counterNumber) {
		if (status == null || !VALID_STATUSES.contains(status)) {
			throw new IllegalArgumentException("Status must be one of: WAITING, SERVING, SERVED");
		}
		if (counterNumber != null && counterNumber <= 0) {
			throw new IllegalArgumentException("Counter number must be a positive integer");
		}
		if ("WAITING".equals(status) && counterNumber != null) {
			throw new IllegalArgumentException("Counter number must be null when status is WAITING");
		}

		// Acquire the shared counter-specific lock before locking rows so manual
		// assignments and callNextCustomer coordinate with a consistent lock order.
		if ("SERVING".equals(status) && counterNumber != null) {
			acquireCounterLock(counterNumber);
		}

		Optional<QueueEntry> existingEntry = queueEntryRepository.findFirstById(id);
		if (existingEntry.isEmpty()) {
			throw new ResourceNotFoundException("Queue entry not found with id: " + id);
		}

		QueueEntry entry = existingEntry.get();
		String currentStatus = entry.getStatus();

		if ("SERVED".equals(currentStatus)) {
			if ("SERVED".equals(status)) {
				return entry;
			}
			throw new InvalidStatusTransitionException(
					"Cannot change status from SERVED to " + status);
		}

		if ("SERVING".equals(currentStatus)) {
			if ("WAITING".equals(status)) {
				entry.setStatus("WAITING");
				entry.setCounterNumber(null);
				return queueEntryRepository.save(entry);
			}
			if ("SERVED".equals(status)) {
				entry.setStatus("SERVED");
				return queueEntryRepository.save(entry);
			}
			throw new InvalidStatusTransitionException(
					"Cannot manually reassign a customer who is already SERVING");
		}

		// Current status is WAITING.
		if ("WAITING".equals(status)) {
			entry.setCounterNumber(null);
			return queueEntryRepository.save(entry);
		}
		if ("SERVED".equals(status)) {
			throw new InvalidStatusTransitionException(
					"Cannot change status from WAITING to SERVED directly");
		}
		if (counterNumber == null) {
			throw new IllegalArgumentException(
					"Counter number is required when changing status to SERVING");
		}
		// Rely on the already-held per-counter advisory lock rather than a second
		// FOR UPDATE scan (which caused InnoDB ErrorCode 1213 deadlocks without an
		// index on (counter_number, status)). Because no non-locking SELECT ran
		// earlier in this transaction, this read observes the latest committed state.
		Optional<QueueEntry> activeEntry = queueEntryRepository
				.findFirstByCounterNumberAndStatusOrderByCreatedAtAsc(counterNumber, "SERVING");
		if (activeEntry.isPresent()) {
			throw new CounterBusyException(
					"Counter " + counterNumber + " is currently serving another customer");
		}
		entry.setStatus("SERVING");
		entry.setCounterNumber(counterNumber);
		return queueEntryRepository.save(entry);
	}

	@Override
	@Transactional
	public Optional<QueueEntry> callNextCustomer(Integer counterNumber) {
		if (counterNumber == null || counterNumber <= 0) {
			throw new IllegalArgumentException("Counter number must be a positive integer");
		}
		acquireCounterLock(counterNumber);
		Optional<QueueEntry> nextEntry = queueEntryRepository
				.findFirstByStatusOrderByCreatedAtAscIdAsc("WAITING");
		Optional<QueueEntry> activeEntry = queueEntryRepository
				.findFirstByCounterNumberAndStatusOrderByCreatedAtAsc(counterNumber, "SERVING");
		if (activeEntry.isPresent()) {
			throw new CounterBusyException(
					"Counter " + counterNumber + " is currently serving another customer");
		}
		if (nextEntry.isEmpty()) {
			return Optional.empty();
		}
		QueueEntry entry = nextEntry.get();
		entry.setStatus("SERVING");
		entry.setCounterNumber(counterNumber);
		return Optional.of(queueEntryRepository.save(entry));
	}

	private void acquireCounterLock(Integer counterNumber) {
		Connection connection = DataSourceUtils.getConnection(dataSource);
		String lockName;
		try {
			String catalog = connection.getCatalog();
			String schemaPrefix = (catalog == null || catalog.isBlank()) ? "default" : catalog;
			lockName = "sq_" + schemaPrefix + "_c_" + counterNumber;
			if (lockName.length() > 64) {
				lockName = "sq_c_" + counterNumber;
			}
			try (PreparedStatement ps = connection.prepareStatement("SELECT GET_LOCK(?, ?)")) {
				ps.setString(1, lockName);
				ps.setInt(2, COUNTER_LOCK_TIMEOUT_SECONDS);
				try (ResultSet rs = ps.executeQuery()) {
					if (!rs.next() || rs.getObject(1) == null || rs.getInt(1) != 1) {
						throw new CounterBusyException(
								"Counter " + counterNumber + " is busy. Please retry.");
					}
				}
			}
		} catch (SQLException ex) {
			throw new IllegalStateException("Database error while locking counter " + counterNumber, ex);
		} finally {
			DataSourceUtils.releaseConnection(connection, dataSource);
		}

		final String acquiredLockName = lockName;
		TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
			@Override
			public void afterCompletion(int status) {
				releaseCounterLock(acquiredLockName);
			}
		});
	}

	private void releaseCounterLock(String lockName) {
		Connection connection = DataSourceUtils.getConnection(dataSource);
		try (PreparedStatement ps = connection.prepareStatement("SELECT RELEASE_LOCK(?)")) {
			ps.setString(1, lockName);
			ps.executeQuery();
		} catch (SQLException ex) {
			LOGGER.warn("Failed to release MySQL advisory lock '{}'", lockName, ex);
		} finally {
			DataSourceUtils.releaseConnection(connection, dataSource);
		}
	}

	@Override
	public Optional<QueueEntry> getCurrentCustomerByCounter(Integer counterNumber) {
		if (counterNumber == null || counterNumber <= 0) {
			throw new IllegalArgumentException("Counter number must be a positive integer");
		}
		return queueEntryRepository
				.findFirstByCounterNumberAndStatusOrderByCreatedAtAsc(counterNumber, "SERVING");
	}

	@Override
	public QueueEntry completeCurrentCustomerByCounter(Integer counterNumber) {
		if (counterNumber == null || counterNumber <= 0) {
			throw new IllegalArgumentException("Counter number must be a positive integer");
		}
		Optional<QueueEntry> currentEntry = queueEntryRepository
				.findFirstByCounterNumberAndStatusOrderByCreatedAtAsc(counterNumber, "SERVING");
		if (currentEntry.isEmpty()) {
			throw new ResourceNotFoundException(
					"No customer currently serving at counter: " + counterNumber);
		}
		QueueEntry entry = currentEntry.get();
		entry.setStatus("SERVED");
		return queueEntryRepository.save(entry);
	}

	@Override
	public QueueStatisticsResponse getQueueStatistics() {
		long total = queueEntryRepository.count();
		long waiting = queueEntryRepository.countByStatus("WAITING");
		long serving = queueEntryRepository.countByStatus("SERVING");
		long served = queueEntryRepository.countByStatus("SERVED");
		return new QueueStatisticsResponse(total, waiting, serving, served);
	}

	@Override
	public Page<QueueEntry> searchQueueEntries(
			String customerName,
			String status,
			String serviceName,
			int page,
			int size,
			String sortBy,
			String direction) {
		String trimmedCustomerName = validateAndTrimOptionalText(customerName, "Customer name");
		String trimmedServiceName = validateAndTrimOptionalText(serviceName, "Service name");
		if (status != null && !VALID_STATUSES.contains(status)) {
			throw new IllegalArgumentException("Status must be one of: WAITING, SERVING, SERVED");
		}
		if (page < 0) {
			throw new IllegalArgumentException("Page must be greater than or equal to 0");
		}
		if (size < 1 || size > 100) {
			throw new IllegalArgumentException("Size must be between 1 and 100");
		}
		if (sortBy == null || !VALID_SORT_FIELDS.contains(sortBy)) {
			throw new IllegalArgumentException("Invalid sort field");
		}
		if (direction == null || (!direction.equalsIgnoreCase("asc") && !direction.equalsIgnoreCase("desc"))) {
			throw new IllegalArgumentException("Direction must be 'asc' or 'desc'");
		}

		Sort.Direction sortDirection = direction.equalsIgnoreCase("asc")
				? Sort.Direction.ASC
				: Sort.Direction.DESC;
		Pageable pageable = PageRequest.of(page, size, Sort.by(sortDirection, sortBy));

		boolean hasName = trimmedCustomerName != null;
		boolean hasStatus = status != null;
		boolean hasService = trimmedServiceName != null;

		if (hasName && hasStatus && hasService) {
			return queueEntryRepository
					.findByCustomerNameContainingIgnoreCaseAndStatusAndServiceNameIgnoreCase(
							trimmedCustomerName, status, trimmedServiceName, pageable);
		}
		if (hasName && hasStatus) {
			return queueEntryRepository.findByCustomerNameContainingIgnoreCaseAndStatus(
					trimmedCustomerName, status, pageable);
		}
		if (hasName && hasService) {
			return queueEntryRepository
					.findByCustomerNameContainingIgnoreCaseAndServiceNameIgnoreCase(
							trimmedCustomerName, trimmedServiceName, pageable);
		}
		if (hasStatus && hasService) {
			return queueEntryRepository.findByStatusAndServiceNameIgnoreCase(
					status, trimmedServiceName, pageable);
		}
		if (hasName) {
			return queueEntryRepository.findByCustomerNameContainingIgnoreCase(
					trimmedCustomerName, pageable);
		}
		if (hasStatus) {
			return queueEntryRepository.findByStatus(status, pageable);
		}
		if (hasService) {
			return queueEntryRepository.findByServiceNameIgnoreCase(trimmedServiceName, pageable);
		}
		return queueEntryRepository.findAll(pageable);
	}

	private String validateAndTrimOptionalText(String value, String fieldName) {
		if (value == null) {
			return null;
		}
		String trimmed = value.trim();
		if (trimmed.isEmpty()) {
			throw new IllegalArgumentException(fieldName + " must not be blank");
		}
		return trimmed;
	}

	@Override
	public void deleteQueueEntry(Long id) {
		queueEntryRepository.deleteById(id);
	}

}
