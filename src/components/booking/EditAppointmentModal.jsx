import React, { useState, useMemo } from 'react';
import { X, Calendar, Clock, AlertCircle, Check, User, Scissors } from 'lucide-react';
import { useBooking } from '../../hooks';
import { generateTimeSlots, validateBookingForm, isFormValid } from '../../utils';
import { checkStaffAvailability } from '../../utils/dateUtils';
import { TimeSlot } from '../index';

/**
 * Edit Appointment Modal Component
 * Allows users to modify existing appointments including services
 * @param {Object} props
 * @param {Object} props.appointment - The appointment to edit
 * @param {Array} props.services - All available services
 * @param {Array} props.staff - All available staff members
 * @param {Function} props.onClose - Close modal handler
 * @param {Function} props.onUpdate - Update success handler
 */
const EditAppointmentModal = ({ appointment, services, staff, onClose, onUpdate }) => {
    const { updateAppointment, appointments, loading } = useBooking();

    // Parse the existing service IDs from the appointment
    const getInitialServiceIds = () => {
        if (appointment.serviceIds && Array.isArray(appointment.serviceIds)) {
            return appointment.serviceIds;
        }
        // Try to match by service names if IDs not available
        const names = appointment.serviceNames?.split(', ') || [];
        return services
            .filter(s => names.includes(s.name))
            .map(s => s.id);
    };

    const [selectedServiceIds, setSelectedServiceIds] = useState(getInitialServiceIds);
    const [selectedStaffId, setSelectedStaffId] = useState(appointment.staffId);
    const [formData, setFormData] = useState({
        date: appointment.date,
        time: appointment.time,
        clientName: appointment.clientName,
        phone: appointment.phone,
        email: appointment.email || '',
        notes: appointment.notes || ''
    });
    const [errors, setErrors] = useState({});
    const [apiError, setApiError] = useState(null);
    const [success, setSuccess] = useState(false);

    const timeSlots = generateTimeSlots();
    const minDate = new Date().toISOString().split('T')[0];

    // Calculate total price and duration based on selected services
    const selectedServices = useMemo(() =>
        services.filter(s => selectedServiceIds.includes(s.id)),
        [services, selectedServiceIds]
    );

    const totalPrice = useMemo(() =>
        selectedServices.reduce((sum, s) => sum + s.price, 0),
        [selectedServices]
    );

    const totalDuration = useMemo(() =>
        selectedServices.reduce((sum, s) => sum + s.duration, 0),
        [selectedServices]
    );

    // Get selected staff member
    const selectedStaff = useMemo(() =>
        staff.find(s => s.id === selectedStaffId),
        [staff, selectedStaffId]
    );

    // Toggle service selection
    const toggleService = (serviceId) => {
        setSelectedServiceIds(prev => {
            if (prev.includes(serviceId)) {
                return prev.filter(id => id !== serviceId);
            }
            return [...prev, serviceId];
        });
        // Reset time when services change (duration affects availability)
        setFormData(prev => ({ ...prev, time: '' }));
    };

    // Handle staff change
    const handleStaffChange = (staffId) => {
        setSelectedStaffId(staffId);
        // Reset time when staff changes
        setFormData(prev => ({ ...prev, time: '' }));
        setApiError(null);
    };

    // Check if time slot is available
    const isSlotAvailable = (time) => {
        if (!selectedStaffId || totalDuration === 0) return false;
        return checkStaffAvailability({
            date: formData.date,
            time: time,
            staffId: selectedStaffId,
            appointments: appointments,
            excludeAppointmentId: appointment.id,
            duration: totalDuration
        });
    };

    // Handle form submission
    const handleSubmit = async (e) => {
        e.preventDefault();
        setApiError(null);

        // Validate at least one service is selected
        if (selectedServiceIds.length === 0) {
            setApiError('Please select at least one service.');
            return;
        }

        // Validate staff is selected
        if (!selectedStaffId) {
            setApiError('Please select a specialist.');
            return;
        }

        // Validate form
        const validationErrors = validateBookingForm(formData);
        if (!isFormValid(validationErrors)) {
            setErrors(validationErrors);
            return;
        }

        // Check if selected time is still available
        if (!isSlotAvailable(formData.time)) {
            setApiError(`Time slot ${formData.time} is no longer available for ${selectedStaff?.name}. Please select a different time.`);
            return;
        }

        try {
            const updatedAppointment = {
                ...formData,
                serviceIds: selectedServiceIds,
                serviceNames: selectedServices.map(s => s.name).join(', '),
                staffId: selectedStaffId,
                staffName: selectedStaff?.name,
                totalPrice: totalPrice,
                totalDuration: totalDuration
            };

            await updateAppointment(appointment.id, updatedAppointment);
            setSuccess(true);
            setTimeout(() => {
                onUpdate();
                onClose();
            }, 1500);
        } catch (error) {
            setApiError(error.message || 'Failed to update appointment');
        }
    };

    // Handle date change
    const handleDateChange = (newDate) => {
        setFormData({ ...formData, date: newDate, time: '' });
        setApiError(null);
    };

    // Group services by category
    const servicesByCategory = useMemo(() => {
        const grouped = {};
        services.forEach(service => {
            if (!grouped[service.category]) {
                grouped[service.category] = [];
            }
            grouped[service.category].push(service);
        });
        return grouped;
    }, [services]);

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-content modal-content--large" onClick={(e) => e.stopPropagation()}>
                {/* Header */}
                <div className="modal-header">
                    <h2 className="modal-title">Edit Appointment</h2>
                    <button onClick={onClose} className="modal-close" aria-label="Close">
                        <X className="icon" />
                    </button>
                </div>

                {/* Success Message */}
                {success && (
                    <div className="success-banner">
                        <Check className="icon" />
                        <span>Appointment updated successfully!</span>
                    </div>
                )}

                {/* API Error */}
                {apiError && (
                    <div className="error-banner">
                        <AlertCircle className="icon" />
                        <span>{apiError}</span>
                    </div>
                )}

                {/* Form */}
                <form onSubmit={handleSubmit} className="edit-appointment-form">
                    {/* Services Selection Section */}
                    <div className="form-section">
                        <h3 className="form-section__title">
                            <Scissors className="icon-xs" />
                            Select Services
                        </h3>
                        <div className="services-selection">
                            {Object.entries(servicesByCategory).map(([category, categoryServices]) => (
                                <div key={category} className="services-category">
                                    <h4 className="services-category__title">
                                        {category.charAt(0).toUpperCase() + category.slice(1)}
                                    </h4>
                                    <div className="services-checkboxes">
                                        {categoryServices.map(service => (
                                            <label
                                                key={service.id}
                                                className={`service-checkbox ${selectedServiceIds.includes(service.id) ? 'service-checkbox--selected' : ''}`}
                                            >
                                                <input
                                                    type="checkbox"
                                                    checked={selectedServiceIds.includes(service.id)}
                                                    onChange={() => toggleService(service.id)}
                                                    className="service-checkbox__input"
                                                />
                                                <div className="service-checkbox__content">
                                                    <span className="service-checkbox__name">{service.name}</span>
                                                    <span className="service-checkbox__meta">
                                                        ${service.price} • {service.duration} min
                                                    </span>
                                                </div>
                                                {selectedServiceIds.includes(service.id) && (
                                                    <Check className="service-checkbox__check" />
                                                )}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                        {selectedServiceIds.length > 0 && (
                            <div className="selection-summary">
                                <strong>Selected:</strong> {selectedServices.map(s => s.name).join(', ')}
                                <br />
                                <strong>Total:</strong> ${totalPrice} • {totalDuration} minutes
                            </div>
                        )}
                    </div>

                    {/* Staff Selection Section */}
                    <div className="form-section">
                        <h3 className="form-section__title">
                            <User className="icon-xs" />
                            Select Specialist
                        </h3>
                        <div className="staff-selection">
                            {staff.map(member => (
                                <label
                                    key={member.id}
                                    className={`staff-option ${selectedStaffId === member.id ? 'staff-option--selected' : ''}`}
                                >
                                    <input
                                        type="radio"
                                        name="staff"
                                        value={member.id}
                                        checked={selectedStaffId === member.id}
                                        onChange={() => handleStaffChange(member.id)}
                                        className="staff-option__input"
                                    />
                                    <div className="staff-option__avatar">
                                        {member.name.charAt(0)}
                                    </div>
                                    <div className="staff-option__info">
                                        <span className="staff-option__name">{member.name}</span>
                                        <span className="staff-option__specialty">{member.specialty}</span>
                                    </div>
                                    {selectedStaffId === member.id && (
                                        <Check className="staff-option__check" />
                                    )}
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* Date & Time Section */}
                    <div className="form-section">
                        <h3 className="form-section__title">Date & Time</h3>

                        <div className="form-group">
                            <label className="form-label">
                                <Calendar className="icon-xs" />
                                Select Date
                            </label>
                            <input
                                type="date"
                                min={minDate}
                                value={formData.date}
                                onChange={(e) => handleDateChange(e.target.value)}
                                className="form-input"
                                required
                            />
                        </div>

                        {formData.date && selectedStaffId && selectedServiceIds.length > 0 && (
                            <div className="form-group">
                                <label className="form-label">
                                    <Clock className="icon-xs" />
                                    Available Time Slots
                                </label>
                                <div className="time-slots-grid">
                                    {timeSlots.map(time => {
                                        const available = isSlotAvailable(time);
                                        return (
                                            <TimeSlot
                                                key={time}
                                                time={time}
                                                available={available}
                                                selected={formData.time === time}
                                                onClick={() => available && setFormData({ ...formData, time })}
                                            />
                                        );
                                    })}
                                </div>
                                {formData.time && (
                                    <p className="form-helper-text">
                                        Selected: {formData.time}
                                    </p>
                                )}
                            </div>
                        )}

                        {formData.date && (!selectedStaffId || selectedServiceIds.length === 0) && (
                            <p className="form-helper-text form-helper-text--warning">
                                Please select services and a specialist to see available time slots.
                            </p>
                        )}
                    </div>

                    {/* Client Details Section */}
                    <div className="form-section">
                        <h3 className="form-section__title">Your Details</h3>

                        <div className="form-group">
                            <label className="form-label">
                                Full Name <span className="form-required">*</span>
                            </label>
                            <input
                                type="text"
                                value={formData.clientName}
                                onChange={(e) => {
                                    setFormData({ ...formData, clientName: e.target.value });
                                    if (errors.clientName) setErrors({ ...errors, clientName: '' });
                                }}
                                className={`form-input ${errors.clientName ? 'form-input--error' : ''}`}
                                placeholder="Jenny Zhus"
                                required
                            />
                            {errors.clientName && (
                                <p className="form-error">
                                    <AlertCircle className="icon-xs" />
                                    {errors.clientName}
                                </p>
                            )}
                        </div>

                        <div className="form-group">
                            <label className="form-label">
                                Phone Number <span className="form-required">*</span>
                            </label>
                            <input
                                type="tel"
                                inputMode="numeric"
                                pattern="[0-9]*"
                                value={formData.phone}
                                onChange={(e) => {
                                    const value = e.target.value.replace(/\D/g, '');
                                    setFormData({ ...formData, phone: value });
                                    if (errors.phone) setErrors({ ...errors, phone: '' });
                                }}
                                className={`form-input ${errors.phone ? 'form-input--error' : ''}`}
                                placeholder="5550100"
                                required
                            />
                            {errors.phone && (
                                <p className="form-error">
                                    <AlertCircle className="icon-xs" />
                                    {errors.phone}
                                </p>
                            )}
                        </div>

                        <div className="form-group">
                            <label className="form-label">Email (Optional)</label>
                            <input
                                type="email"
                                value={formData.email}
                                onChange={(e) => {
                                    setFormData({ ...formData, email: e.target.value });
                                    if (errors.email) setErrors({ ...errors, email: '' });
                                }}
                                className={`form-input ${errors.email ? 'form-input--error' : ''}`}
                                placeholder="jenny@example.com"
                            />
                            {errors.email && (
                                <p className="form-error">
                                    <AlertCircle className="icon-xs" />
                                    {errors.email}
                                </p>
                            )}
                        </div>

                        <div className="form-group">
                            <label className="form-label">Special Notes (Optional)</label>
                            <textarea
                                value={formData.notes}
                                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                                rows={3}
                                className="form-textarea"
                                placeholder="Any special requests or preferences..."
                            />
                        </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="modal-actions">
                        <button
                            type="button"
                            onClick={onClose}
                            className="btn btn--secondary"
                            disabled={loading}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="btn btn--primary"
                            disabled={loading || !formData.date || !formData.time || selectedServiceIds.length === 0 || !selectedStaffId || success}
                        >
                            {loading ? 'Updating...' : 'Update Appointment'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default EditAppointmentModal;
