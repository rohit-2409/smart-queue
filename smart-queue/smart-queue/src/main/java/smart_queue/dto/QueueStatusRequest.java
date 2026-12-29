package smart_queue.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;

public class QueueStatusRequest {

	@NotBlank(message = "Status is required")
	@Pattern(regexp = "WAITING|SERVING|SERVED", message = "Status must be one of: WAITING, SERVING, SERVED")
	private String status;

	@Positive(message = "Counter number must be a positive integer")
	private Integer counterNumber;

	public QueueStatusRequest() {
	}

	public String getStatus() {
		return status;
	}

	public void setStatus(String status) {
		this.status = status;
	}

	public Integer getCounterNumber() {
		return counterNumber;
	}

	public void setCounterNumber(Integer counterNumber) {
		this.counterNumber = counterNumber;
	}

}
