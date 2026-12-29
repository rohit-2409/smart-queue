package smart_queue.dto;

import jakarta.validation.constraints.NotBlank;

public class QueueEntryRequest {

    @NotBlank(message = "Customer name is required")
    private String customerName;

    @NotBlank(message = "Service name is required")
    private String serviceName;

    public String getCustomerName() {
        return customerName;
    }

    public void setCustomerName(String customerName) {
        this.customerName = customerName;
    }

    public String getServiceName() {
        return serviceName;
    }

    public void setServiceName(String serviceName) {
        this.serviceName = serviceName;
    }
}