package smart_queue.repository;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import smart_queue.entity.QueueEntry;

public interface QueueEntryRepository extends JpaRepository<QueueEntry, Long> {

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	Optional<QueueEntry> findFirstById(Long id);

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	Optional<QueueEntry> findFirstByStatusOrderByCreatedAtAscIdAsc(String status);

	@Lock(LockModeType.PESSIMISTIC_WRITE)
	Optional<QueueEntry> findFirstByCounterNumberAndStatusOrderByCreatedAtAscIdAsc(
			Integer counterNumber, String status);

	Optional<QueueEntry> findFirstByCounterNumberAndStatusOrderByCreatedAtAsc(Integer counterNumber, String status);

	long countByStatus(String status);

	Page<QueueEntry> findByCustomerNameContainingIgnoreCase(String customerName, Pageable pageable);

	Page<QueueEntry> findByStatus(String status, Pageable pageable);

	Page<QueueEntry> findByServiceNameIgnoreCase(String serviceName, Pageable pageable);

	Page<QueueEntry> findByCustomerNameContainingIgnoreCaseAndStatus(
			String customerName, String status, Pageable pageable);

	Page<QueueEntry> findByCustomerNameContainingIgnoreCaseAndServiceNameIgnoreCase(
			String customerName, String serviceName, Pageable pageable);

	Page<QueueEntry> findByStatusAndServiceNameIgnoreCase(
			String status, String serviceName, Pageable pageable);

	Page<QueueEntry> findByCustomerNameContainingIgnoreCaseAndStatusAndServiceNameIgnoreCase(
			String customerName, String status, String serviceName, Pageable pageable);

}
