package smart_queue.dto;

public class QueueStatisticsResponse {

	private final long total;
	private final long waiting;
	private final long serving;
	private final long served;

	public QueueStatisticsResponse(long total, long waiting, long serving, long served) {
		this.total = total;
		this.waiting = waiting;
		this.serving = serving;
		this.served = served;
	}

	public long getTotal() {
		return total;
	}

	public long getWaiting() {
		return waiting;
	}

	public long getServing() {
		return serving;
	}

	public long getServed() {
		return served;
	}

}
