import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Platform,
  ScrollView,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';

interface DateTimePickerProps {
  label: string;
  selectedDate: Date;
  selectedTime: string; // Format: "HH:MM"
  onDateChange: (date: Date) => void;
  onTimeChange: (time: string) => void;
}

const DateTimePicker: React.FC<DateTimePickerProps> = ({
  label,
  selectedDate,
  selectedTime,
  onDateChange,
  onTimeChange,
}) => {
  const [showTimePicker, setShowTimePicker] = useState(false);

  const formatTime = (time: string): string => {
    if (!time) return 'Select time';
    const [hours, minutes] = time.split(':');
    const hour = parseInt(hours, 10);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${displayHour}:${minutes.padStart(2, '0')} ${ampm}`;
  };

  const renderTimePicker = () => {
    const hours = Array.from({ length: 24 }, (_, i) => i);
    const minutes = Array.from({ length: 60 }, (_, i) => i);

    const [currentHour, currentMinute] = selectedTime
      ? selectedTime.split(':').map(Number)
      : [new Date().getHours(), new Date().getMinutes()];

    return (
      <Modal
        visible={showTimePicker}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowTimePicker(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowTimePicker(false)}
        >
          <View style={styles.timePickerContainer}>
            <View style={styles.timePickerHeader}>
              <Text style={styles.timePickerTitle}>Select Time</Text>
              <TouchableOpacity
                onPress={() => setShowTimePicker(false)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
              </TouchableOpacity>
            </View>

            <View style={styles.timePickerContent}>
              {/* Hour Picker */}
              <View style={styles.timeColumn}>
                <Text style={styles.timeColumnLabel}>Hour</Text>
                <ScrollView style={styles.timeScrollView} showsVerticalScrollIndicator={false}>
                  {hours.map((hour) => {
                    const isSelected = hour === currentHour;
                    return (
                      <TouchableOpacity
                        key={hour}
                        style={[
                          styles.timeOption,
                          isSelected && styles.timeOptionSelected,
                        ]}
                        onPress={() => {
                          const newTime = `${String(hour).padStart(2, '0')}:${String(currentMinute).padStart(2, '0')}`;
                          onTimeChange(newTime);
                        }}
                      >
                        <Text
                          style={[
                            styles.timeOptionText,
                            isSelected && styles.timeOptionTextSelected,
                          ]}
                        >
                          {hour % 12 || 12}
                        </Text>
                        <Text
                          style={[
                            styles.timeAmPm,
                            isSelected && styles.timeAmPmSelected,
                          ]}
                        >
                          {hour >= 12 ? 'PM' : 'AM'}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Minute Picker */}
              <View style={styles.timeColumn}>
                <Text style={styles.timeColumnLabel}>Minute</Text>
                <ScrollView style={styles.timeScrollView} showsVerticalScrollIndicator={false}>
                  {minutes
                    .filter((m) => m % 5 === 0) // Show only 5-minute intervals
                    .map((minute) => {
                      const isSelected = minute === currentMinute;
                      return (
                        <TouchableOpacity
                          key={minute}
                          style={[
                            styles.timeOption,
                            isSelected && styles.timeOptionSelected,
                          ]}
                          onPress={() => {
                            const newTime = `${String(currentHour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
                            onTimeChange(newTime);
                          }}
                        >
                          <Text
                            style={[
                              styles.timeOptionText,
                              isSelected && styles.timeOptionTextSelected,
                            ]}
                          >
                            {String(minute).padStart(2, '0')}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                </ScrollView>
              </View>
            </View>

            <TouchableOpacity
              style={styles.timePickerDoneButton}
              onPress={() => setShowTimePicker(false)}
            >
              <Text style={styles.timePickerDoneText}>Done</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    );
  };

  const formatDate = (date: Date): string => {
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  const [showDatePicker, setShowDatePicker] = useState(false);
  const [currentMonth, setCurrentMonth] = useState<Date>(() => {
    // Initialize with the selected date's month
    return new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1);
  });

  // Update currentMonth when selectedDate changes (if modal is closed)
  useEffect(() => {
    if (!showDatePicker) {
      setCurrentMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
    }
  }, [selectedDate, showDatePicker]);

  const navigateMonth = (direction: 'prev' | 'next') => {
    const newMonth = new Date(currentMonth);
    if (direction === 'prev') {
      newMonth.setMonth(newMonth.getMonth() - 1);
    } else {
      newMonth.setMonth(newMonth.getMonth() + 1);
    }
    setCurrentMonth(newMonth);
  };

  const renderDatePicker = () => {
    const daysInMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 0).getDate();
    const firstDay = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1).getDay();
    const days: (number | null)[] = [];

    for (let i = 0; i < firstDay; i++) {
      days.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      days.push(day);
    }

    const monthName = currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    return (
      <Modal
        visible={showDatePicker}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowDatePicker(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowDatePicker(false)}
        >
          <View style={styles.datePickerContainer}>
            <View style={styles.datePickerHeader}>
              <Text style={styles.datePickerTitle}>Select Date</Text>
              <TouchableOpacity
                onPress={() => setShowDatePicker(false)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
              </TouchableOpacity>
            </View>
            <View style={styles.calendarContainer}>
              <View style={styles.calendarHeader}>
                <TouchableOpacity onPress={() => navigateMonth('prev')} style={styles.monthNavButton}>
                  <Ionicons name="chevron-back" size={24} color={UI_COLORS.PRIMARY} />
                </TouchableOpacity>
                <Text style={styles.monthTitle}>{monthName}</Text>
                <TouchableOpacity onPress={() => navigateMonth('next')} style={styles.monthNavButton}>
                  <Ionicons name="chevron-forward" size={24} color={UI_COLORS.PRIMARY} />
                </TouchableOpacity>
              </View>
              <View style={styles.weekDaysRow}>
                {weekDays.map((day, index) => (
                  <View key={index} style={styles.weekDayCell}>
                    <Text style={styles.weekDayText}>{day}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.calendarGrid}>
                {days.map((day, index) => {
                  if (day === null) {
                    return <View key={index} style={styles.dayCell} />;
                  }
                  const date = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
                  const isSelected = date.toDateString() === selectedDate.toDateString();
                  return (
                    <TouchableOpacity
                      key={index}
                      style={[styles.dayCell, isSelected && styles.selectedDayCell]}
                      onPress={() => {
                        onDateChange(date);
                        setShowDatePicker(false);
                      }}
                    >
                      <Text style={[styles.dayText, isSelected && styles.selectedDayText]}>
                        {day}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    );
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {/* Date Picker */}
        <View style={styles.dateTimeSection}>
          <Text style={styles.sectionLabel}>Date</Text>
          <TouchableOpacity
            style={styles.dateButton}
            onPress={() => setShowDatePicker(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="calendar-outline" size={20} color={UI_COLORS.PRIMARY} />
            <Text style={styles.dateButtonText}>{formatDate(selectedDate)}</Text>
          </TouchableOpacity>
        </View>

        {/* Time Picker */}
        <View style={styles.dateTimeSection}>
          <Text style={styles.sectionLabel}>Time</Text>
          <TouchableOpacity
            style={styles.timeButton}
            onPress={() => setShowTimePicker(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="time-outline" size={20} color={UI_COLORS.PRIMARY} />
            <Text style={styles.timeButtonText}>{formatTime(selectedTime)}</Text>
          </TouchableOpacity>
        </View>
      </View>
      {renderTimePicker()}
      {renderDatePicker()}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    marginBottom: 12,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  dateTimeSection: {
    flex: 1,
  },
  sectionLabel: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    opacity: 0.7,
    marginBottom: 8,
    fontWeight: '500',
  },
  timeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: UI_COLORS.LIGHT,
    gap: 8,
  },
  timeButtonText: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    fontWeight: '500',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  timePickerContainer: {
    backgroundColor: 'white',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 20,
    paddingBottom: 40,
    maxHeight: '60%',
  },
  timePickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  timePickerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
  },
  closeButton: {
    padding: 4,
  },
  timePickerContent: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingTop: 20,
    maxHeight: 300,
  },
  timeColumn: {
    flex: 1,
    alignItems: 'center',
  },
  timeColumnLabel: {
    fontSize: 12,
    color: UI_COLORS.DARK,
    opacity: 0.6,
    marginBottom: 8,
    fontWeight: '600',
  },
  timeScrollView: {
    width: '100%',
    maxHeight: 200,
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'white',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: UI_COLORS.LIGHT,
    gap: 8,
  },
  dateButtonText: {
    fontSize: 16,
    color: UI_COLORS.DARK,
    fontWeight: '500',
  },
  datePickerContainer: {
    backgroundColor: 'white',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 20,
    paddingBottom: 40,
    maxHeight: '70%',
  },
  datePickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  datePickerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
  },
  calendarContainer: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  monthNavButton: {
    padding: 8,
  },
  monthTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    textAlign: 'center',
  },
  weekDaysRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  weekDayCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
  },
  weekDayText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#999',
  },
  calendarGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  selectedDayCell: {
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 20,
  },
  dayText: {
    fontSize: 14,
    color: UI_COLORS.DARK,
  },
  selectedDayText: {
    color: 'white',
    fontWeight: '600',
  },
  timeOption: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginBottom: 4,
    alignItems: 'center',
  },
  timeOptionSelected: {
    backgroundColor: UI_COLORS.PRIMARY + '20',
  },
  timeOptionText: {
    fontSize: 18,
    color: UI_COLORS.DARK,
    fontWeight: '500',
  },
  timeOptionTextSelected: {
    color: UI_COLORS.PRIMARY,
    fontWeight: 'bold',
  },
  timeAmPm: {
    fontSize: 10,
    color: UI_COLORS.DARK,
    opacity: 0.6,
    marginTop: 2,
  },
  timeAmPmSelected: {
    color: UI_COLORS.PRIMARY,
    opacity: 1,
  },
  timePickerDoneButton: {
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 12,
    padding: 16,
    marginHorizontal: 20,
    marginTop: 20,
    alignItems: 'center',
  },
  timePickerDoneText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: 'white',
  },
});

export default DateTimePicker;

