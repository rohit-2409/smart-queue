package smart_queue.service;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import smart_queue.dto.QueueStatisticsResponse;
import smart_queue.entity.QueueEntry;

public interface QueueEntryService {

	QueueEntry createQueueEntry(QueueEntry queueEntry);

	List<QueueEntry> getAllQueueEntries();

	Optional<QueueEntry> getQueueEntryById(Long id);

	QueueEntry updateQueueEntryStatus(Long id, String status);

	QueueEntry updateQueueEntryStatus(Long id, String status, Integer counterNumber);

	Optional<QueueEntry> callNextCustomer(Integer counterNumber);

	Optional<QueueEntry> getCurrentCustomerByCounter(Integer counterNumber);

	QueueEntry completeCurrentCustomerByCounter(Integer counterNumber);

	QueueStatisticsResponse getQueueStatistics();

	Page<QueueEntry> searchQueueEntries(
			String customerName,
			String status,
			String serviceName,
			int page,
			int size,
			String sortBy,
			String direction);

	void deleteQueueEntry(Long id);

}
