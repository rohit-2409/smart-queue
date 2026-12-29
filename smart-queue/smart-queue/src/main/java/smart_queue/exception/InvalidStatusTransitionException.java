package smart_queue.exception;

public class InvalidStatusTransitionException extends RuntimeException {

	public InvalidStatusTransitionException(String message) {
		super(message);
	}

}
