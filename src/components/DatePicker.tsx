import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Dimensions,
} from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { UI_COLORS } from '../utils/constants';
import { supabaseWorkoutService } from '../services/SupabaseWorkoutService';

const { width: screenWidth } = Dimensions.get('window');

interface DatePickerProps {
  selectedDate: Date;
  onDateChange: (date: Date) => void;
}

const DatePicker: React.FC<DatePickerProps> = ({ selectedDate, onDateChange }) => {
  const [showCalendar, setShowCalendar] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
  const [workoutDates, setWorkoutDates] = useState<string[]>([]);
  const [loadingWorkoutDates, setLoadingWorkoutDates] = useState(false);

  const formatShortDate = (date: Date): string => {
    const options: Intl.DateTimeFormatOptions = { 
      weekday: 'short',
      month: 'short', 
      day: 'numeric',
      year: 'numeric'
    };
    return date.toLocaleDateString('en-US', options);
  };

  const goToPreviousDate = () => {
    const prevDate = new Date(selectedDate);
    prevDate.setDate(prevDate.getDate() - 1);
    onDateChange(prevDate);
  };

  const goToNextDate = () => {
    const nextDate = new Date(selectedDate);
    nextDate.setDate(nextDate.getDate() + 1);
    // Only allow going forward if it's still today or in the past
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    if (nextDate <= today) {
      onDateChange(nextDate);
    }
  };

  const isToday = (date: Date): boolean => {
    const today = new Date();
    return (
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    );
  };

  const isSelected = (date: Date): boolean => {
    return (
      date.getDate() === selectedDate.getDate() &&
      date.getMonth() === selectedDate.getMonth() &&
      date.getFullYear() === selectedDate.getFullYear()
    );
  };

  const isPastDate = (date: Date): boolean => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const checkDate = new Date(date);
    checkDate.setHours(0, 0, 0, 0);
    return checkDate < today;
  };

  const getDaysInMonth = (date: Date): number => {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (date: Date): number => {
    return new Date(date.getFullYear(), date.getMonth(), 1).getDay();
  };

  const loadWorkoutDates = async () => {
    if (!showCalendar) return;
    
    setLoadingWorkoutDates(true);
    try {
      await supabaseWorkoutService.initialize();
      
      // Get first and last day of current month
      const year = currentMonth.getFullYear();
      const month = currentMonth.getMonth();
      const startDate = new Date(year, month, 1);
      const endDate = new Date(year, month + 1, 0); // Last day of month
      
      const dates = await supabaseWorkoutService.getWorkoutDates(startDate, endDate);
      setWorkoutDates(dates);
    } catch (error) {
      console.error('[DatePicker] Error loading workout dates:', error);
    } finally {
      setLoadingWorkoutDates(false);
    }
  };

  useEffect(() => {
    if (showCalendar) {
      loadWorkoutDates();
    }
  }, [showCalendar, currentMonth]);

  const navigateMonth = (direction: 'prev' | 'next') => {
    const newMonth = new Date(currentMonth);
    if (direction === 'prev') {
      newMonth.setMonth(newMonth.getMonth() - 1);
    } else {
      newMonth.setMonth(newMonth.getMonth() + 1);
    }
    setCurrentMonth(newMonth);
  };

  const selectDate = (day: number) => {
    const newDate = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
    if (isPastDate(newDate) || isToday(newDate)) {
      onDateChange(newDate);
      setShowCalendar(false);
    }
  };

  const hasWorkout = (day: number): boolean => {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return workoutDates.includes(dateString);
  };

  const renderCalendar = () => {
    const daysInMonth = getDaysInMonth(currentMonth);
    const firstDay = getFirstDayOfMonth(currentMonth);
    const days: (number | null)[] = [];

    // Add empty cells for days before the first day of the month
    for (let i = 0; i < firstDay; i++) {
      days.push(null);
    }

    // Add all days of the month
    for (let day = 1; day <= daysInMonth; day++) {
      days.push(day);
    }

    const monthName = currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    return (
      <View style={styles.calendarContainer}>
        <View style={styles.calendarHeader}>
          <TouchableOpacity onPress={() => navigateMonth('prev')} style={styles.monthNavButton}>
            <Ionicons name="chevron-back" size={24} color={UI_COLORS.PRIMARY} />
          </TouchableOpacity>
          <Text style={styles.monthTitle}>{monthName}</Text>
          <TouchableOpacity 
            onPress={() => navigateMonth('next')} 
            style={styles.monthNavButton}
            disabled={!isPastDate(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))}
          >
            <Ionicons 
              name="chevron-forward" 
              size={24} 
              color={isPastDate(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1)) ? UI_COLORS.PRIMARY : '#ccc'} 
            />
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
              return <View key={`empty-${index}`} style={styles.dayCell} />;
            }

            const date = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
            const past = isPastDate(date);
            const today = isToday(date);
            const selected = isSelected(date);
            const hasWorkoutOnDay = hasWorkout(day);

            return (
              <TouchableOpacity
                key={index}
                style={[
                  styles.dayCell,
                  selected && styles.selectedDayCell,
                  today && !selected && styles.todayCell,
                ]}
                onPress={() => past || today ? selectDate(day) : undefined}
                disabled={!past && !today}
              >
                {hasWorkoutOnDay ? (
                  <Ionicons name="checkmark-circle" size={24} color={UI_COLORS.SUCCESS} />
                ) : (
                  <Text
                    style={[
                      styles.dayText,
                      selected && styles.selectedDayText,
                      today && !selected && styles.todayText,
                      !past && !today && styles.disabledDayText,
                    ]}
                  >
                    {day}
                  </Text>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.dateSelector}
        onPress={() => setShowCalendar(true)}
        activeOpacity={0.7}
      >
        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation();
            goToPreviousDate();
          }}
          style={styles.navButton}
        >
          <Ionicons name="chevron-back" size={20} color={UI_COLORS.PRIMARY} />
        </TouchableOpacity>
        
        <View style={styles.dateTextContainer}>
          <Text style={styles.dateText}>{formatShortDate(selectedDate)}</Text>
        </View>

        <TouchableOpacity
          onPress={(e) => {
            e.stopPropagation();
            goToNextDate();
          }}
          style={styles.navButton}
          disabled={isToday(selectedDate)}
        >
          <Ionicons 
            name="chevron-forward" 
            size={20} 
            color={isToday(selectedDate) ? '#ccc' : UI_COLORS.PRIMARY} 
          />
        </TouchableOpacity>
      </TouchableOpacity>

      <Modal
        visible={showCalendar}
        transparent={true}
        animationType="none"
        onRequestClose={() => setShowCalendar(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowCalendar(false)}
        >
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Date</Text>
              <TouchableOpacity
                onPress={() => setShowCalendar(false)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={24} color={UI_COLORS.DARK} />
              </TouchableOpacity>
            </View>
            {renderCalendar()}
            
            {/* Legend */}
            <View style={styles.legend}>
              <View style={styles.legendItem}>
                <Ionicons name="checkmark-circle" size={20} color={UI_COLORS.SUCCESS} />
                <Text style={styles.legendText}>Workout logged</Text>
              </View>
            </View>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  dateSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  navButton: {
    padding: 4,
  },
  dateTextContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateText: {
    fontSize: 16,
    fontWeight: '600',
    color: UI_COLORS.DARK,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: 'white',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 20,
    paddingBottom: 40,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E0E0E0',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: UI_COLORS.DARK,
  },
  closeButton: {
    padding: 4,
  },
  calendarContainer: {
    paddingHorizontal: 20,
    paddingTop: 20,
  },
  calendarHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  monthNavButton: {
    padding: 8,
  },
  monthTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: UI_COLORS.DARK,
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
    width: `${100 / 7}%`, // Exactly 1/7 of container width to ensure 7 cells per row
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  selectedDayCell: {
    backgroundColor: UI_COLORS.PRIMARY,
    borderRadius: 20,
  },
  todayCell: {
    backgroundColor: UI_COLORS.PRIMARY + '20',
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
  todayText: {
    color: UI_COLORS.PRIMARY,
    fontWeight: '600',
  },
  disabledDayText: {
    color: '#ccc',
  },
  legend: {
    borderTopWidth: 1,
    borderTopColor: '#E0E0E0',
    paddingTop: 16,
    marginTop: 20,
    alignItems: 'center',
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  legendText: {
    fontSize: 14,
    color: UI_COLORS.DARK,
  },
});

export default DatePicker;

