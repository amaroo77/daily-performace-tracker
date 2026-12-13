(function (global) {
  'use strict';

  const {
    toLocalDateStr,
    addDays,
    getWeekday,
    getWeekBounds,
    getMonthBounds,
    parseLocalDate,
    round1
  } = global.AppUtils;

  function isHabitScheduledOnDate(habit, dateStr, category) {
    if (!habit || habit.active === false) return false;
    if (category && category.active === false) return false;

    const sched = habit.schedule || { type: 'daily' };
    if (sched.type === 'daily') return true;
    if (sched.type === 'weekly') {
      const days = Array.isArray(sched.days) ? sched.days : [];
      return days.includes(getWeekday(dateStr));
    }
    if (sched.type === 'range') {
      const afterStart = !sched.startDate || dateStr >= sched.startDate;
      const beforeEnd = !sched.endDate || dateStr <= sched.endDate;
      return afterStart && beforeEnd;
    }
    return true;
  }

  /**
   * Continuous automatic evaluation for any dateStr.
   * - Scheduled habits without a selection count as 0%.
   * - Unscheduled habits are excluded unless a historical record already exists for that habit on dateStr.
   * - Preserves original habitName, categoryId, categoryName, selectedLabel, percentage, and color from habitRecords.
   */
  function evaluateDate(dateStr, categories, habits, dailyRecord) {
    const catMap = new Map(categories.map((c) => [c.id, c]));
    const habitMap = new Map(habits.map((h) => [h.id, h]));
    const existingRecords = (dailyRecord && Array.isArray(dailyRecord.habitRecords)) ? dailyRecord.habitRecords : [];
    const recMap = new Map(existingRecords.map((r) => [r.habitId, r]));

    const catGroups = new Map();

    // Seed active categories so they can show N/A if 0 scheduled
    for (const cat of categories) {
      if (cat.active !== false) {
        catGroups.set(cat.id, {
          categoryId: cat.id,
          categoryName: cat.name,
          items: []
        });
      }
    }

    const seenHabitIds = new Set();

    // 1. Add all currently active scheduled habits
    for (const habit of habits) {
      const cat = catMap.get(habit.categoryId);
      if (isHabitScheduledOnDate(habit, dateStr, cat)) {
        seenHabitIds.add(habit.id);
        const rec = recMap.get(habit.id) || null;
        // Preserve original category association if a historical record already exists
        const targetCatId = rec?.categoryId || habit.categoryId;
        const targetCatName = rec?.categoryName || (cat ? cat.name : 'Uncategorized');

        if (!catGroups.has(targetCatId)) {
          catGroups.set(targetCatId, {
            categoryId: targetCatId,
            categoryName: targetCatName,
            items: []
          });
        }
        catGroups.get(targetCatId).items.push({
          habitId: habit.id,
          habitName: rec?.habitName || habit.name,
          description: habit.description || '',
          scoringOptions: habit.scoringOptions || [],
          record: rec,
          isScheduled: true
        });
      }
    }

    // 2. Preserve any historical habitRecords whose habit was later deleted, paused, moved, or unscheduled
    for (const rec of existingRecords) {
      if (seenHabitIds.has(rec.habitId)) continue;
      const liveHabit = habitMap.get(rec.habitId);
      const targetCatId = rec.categoryId || liveHabit?.categoryId || 'archived';
      const targetCatName = rec.categoryName || catMap.get(targetCatId)?.name || 'Archived Category';

      if (!catGroups.has(targetCatId)) {
        catGroups.set(targetCatId, {
          categoryId: targetCatId,
          categoryName: targetCatName,
          items: []
        });
      }
      catGroups.get(targetCatId).items.push({
        habitId: rec.habitId,
        habitName: rec.habitName || liveHabit?.name || 'Deleted Habit',
        description: liveHabit?.description || '',
        scoringOptions: liveHabit?.scoringOptions || [],
        record: rec,
        isScheduled: true
      });
    }

    const categorySummaries = [];
    let totalScheduled = 0;
    let totalRecorded = 0;

    for (const grp of catGroups.values()) {
      const scheduledCount = grp.items.length;
      const recordedCount = grp.items.filter((i) => i.record !== null && i.record !== undefined).length;
      const sumPct = grp.items.reduce((acc, i) => acc + (i.record ? Number(i.record.percentage) : 0), 0);
      const score = scheduledCount > 0 ? round1(sumPct / scheduledCount) : null;

      totalScheduled += scheduledCount;
      totalRecorded += recordedCount;

      categorySummaries.push({
        categoryId: grp.categoryId,
        categoryName: grp.categoryName,
        scheduledCount,
        recordedCount,
        score,
        items: grp.items
      });
    }

    const validCats = categorySummaries.filter((c) => c.scheduledCount > 0 && c.score !== null);
    const overallScore = validCats.length > 0
      ? round1(validCats.reduce((acc, c) => acc + c.score, 0) / validCats.length)
      : null;

    return {
      date: dateStr,
      categorySummaries,
      overallScore,
      scheduledCount: totalScheduled,
      recordedCount: totalRecorded,
      dailyRecord: dailyRecord || null
    };
  }

  /**
   * Builds an updated dailyRecord ready for immediate IndexedDB save.
   */
  function buildUpdatedDailyRecord(dateStr, categories, habits, updatedHabitRecords) {
    const draft = {
      date: dateStr,
      habitRecords: updatedHabitRecords,
      updatedAt: new Date().toISOString()
    };
    const evalRes = evaluateDate(dateStr, categories, habits, draft);
    const categoryScores = {};
    const categorySnapshots = {};

    for (const cs of evalRes.categorySummaries) {
      if (cs.scheduledCount > 0 && cs.score !== null) {
        categoryScores[cs.categoryId] = cs.score;
        categorySnapshots[cs.categoryId] = {
          name: cs.categoryName,
          scheduledCount: cs.scheduledCount,
          score: cs.score
        };
      }
    }

    return {
      date: dateStr,
      habitRecords: updatedHabitRecords,
      categoryScores,
      categorySnapshots,
      overallScore: evalRes.overallScore,
      updatedAt: draft.updatedAt
    };
  }

  /**
   * Computes all 4 Analytics sections strictly from stored dailyRecords.
   */
  function computeAnalytics(categories, habits, dailyRecords, settings = {}) {
    const weekStartsOn = settings.weekStartsOn ?? 1;
    const todayStr = toLocalDateStr();

    // Evaluate all stored records dynamically so any edit immediately reflects
    const evaluatedDays = [...dailyRecords]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((rec) => ({
        rec,
        evalRes: evaluateDate(rec.date, categories, habits, rec)
      }))
      .filter((x) => x.evalRes.overallScore !== null && x.evalRes.scheduledCount > 0);

    const avgOf = (arr) => arr.length ? round1(arr.reduce((a, b) => a + b, 0) / arr.length) : null;

    const thisWeek = getWeekBounds(todayStr, weekStartsOn);
    const lastWeekAnchor = addDays(thisWeek.start, -1);
    const lastWeek = getWeekBounds(lastWeekAnchor, weekStartsOn);

    const todayDate = parseLocalDate(todayStr);
    const thisMonth = getMonthBounds(todayDate.getFullYear(), todayDate.getMonth());
    const prevMonthDate = new Date(todayDate.getFullYear(), todayDate.getMonth() - 1, 1);
    const lastMonth = getMonthBounds(prevMonthDate.getFullYear(), prevMonthDate.getMonth());

    const thisYearStr = String(todayDate.getFullYear());
    const lastYearStr = String(todayDate.getFullYear() - 1);

    const inRange = (d, start, end) => d >= start && d <= end;

    const dailyAvg = avgOf(evaluatedDays.map((x) => x.evalRes.overallScore));
    const weeklyAvg = avgOf(evaluatedDays.filter((x) => inRange(x.rec.date, thisWeek.start, thisWeek.end)).map((x) => x.evalRes.overallScore));
    const lastWeeklyAvg = avgOf(evaluatedDays.filter((x) => inRange(x.rec.date, lastWeek.start, lastWeek.end)).map((x) => x.evalRes.overallScore));
    const monthlyAvg = avgOf(evaluatedDays.filter((x) => inRange(x.rec.date, thisMonth.start, thisMonth.end)).map((x) => x.evalRes.overallScore));
    const lastMonthlyAvg = avgOf(evaluatedDays.filter((x) => inRange(x.rec.date, lastMonth.start, lastMonth.end)).map((x) => x.evalRes.overallScore));
    const yearlyAvg = avgOf(evaluatedDays.filter((x) => x.rec.date.startsWith(thisYearStr)).map((x) => x.evalRes.overallScore));
    const lastYearlyAvg = avgOf(evaluatedDays.filter((x) => x.rec.date.startsWith(lastYearStr)).map((x) => x.evalRes.overallScore));

    let bestDay = null;
    let lowestDay = null;
    for (const x of evaluatedDays) {
      const item = { date: x.rec.date, overallScore: x.evalRes.overallScore };
      if (!bestDay || item.overallScore > bestDay.overallScore) bestDay = item;
      if (!lowestDay || item.overallScore < lowestDay.overallScore) lowestDay = item;
    }

    const overallTrend = evaluatedDays.slice(-30).map((x) => ({
      date: x.rec.date,
      label: x.rec.date.slice(5),
      value: x.evalRes.overallScore
    }));

    // B. Category Analytics
    const catStatsMap = new Map();
    for (const c of categories) {
      catStatsMap.set(c.id, { id: c.id, name: c.name, active: c.active !== false, scores: [], series: [] });
    }
    for (const x of evaluatedDays) {
      for (const cs of x.evalRes.categorySummaries) {
        if (cs.scheduledCount === 0 || cs.score === null) continue;
        if (!catStatsMap.has(cs.categoryId)) {
          catStatsMap.set(cs.categoryId, {
            id: cs.categoryId,
            name: cs.categoryName || 'Deleted Category',
            active: false,
            scores: [],
            series: []
          });
        }
        const entry = catStatsMap.get(cs.categoryId);
        entry.scores.push(Number(cs.score));
        entry.series.push({ date: x.rec.date, value: Number(cs.score) });
      }
    }

    const categoryAnalytics = Array.from(catStatsMap.values())
      .map((c) => ({
        id: c.id,
        name: c.name,
        active: c.active,
        count: c.scores.length,
        average: avgOf(c.scores),
        series: c.series
      }))
      .filter((c) => c.count > 0)
      .sort((a, b) => b.average - a.average);

    const strongestCategory = categoryAnalytics[0] || null;
    const weakestCategory = categoryAnalytics.length > 0 ? categoryAnalytics[categoryAnalytics.length - 1] : null;

    // C. Habit Analytics
    const habitStatsMap = new Map();
    for (const h of habits) {
      habitStatsMap.set(h.id, { id: h.id, name: h.name, categoryId: h.categoryId, records: [] });
    }
    for (const x of evaluatedDays) {
      for (const cs of x.evalRes.categorySummaries) {
        for (const item of cs.items) {
          if (!habitStatsMap.has(item.habitId)) {
            habitStatsMap.set(item.habitId, {
              id: item.habitId,
              name: item.habitName || 'Deleted Habit',
              categoryId: cs.categoryId,
              records: []
            });
          }
          habitStatsMap.get(item.habitId).records.push({
            date: x.rec.date,
            percentage: item.record ? Number(item.record.percentage) : 0
          });
        }
      }
    }

    const habitAnalytics = Array.from(habitStatsMap.values())
      .filter((h) => h.records.length > 0)
      .map((h) => {
        const sortedRecs = h.records.sort((a, b) => a.date.localeCompare(b.date));
        const average = avgOf(sortedRecs.map((x) => x.percentage));
        let trendDelta = 0;
        if (sortedRecs.length >= 2) {
          const mid = Math.floor(sortedRecs.length / 2);
          const firstHalf = avgOf(sortedRecs.slice(0, mid).map((x) => x.percentage));
          const secondHalf = avgOf(sortedRecs.slice(mid).map((x) => x.percentage));
          trendDelta = round1(secondHalf - firstHalf);
        }
        return {
          id: h.id,
          name: h.name,
          count: sortedRecs.length,
          average,
          trendDelta
        };
      })
      .sort((a, b) => b.average - a.average);

    const bestHabits = habitAnalytics.slice(0, 5);
    const lowestHabits = [...habitAnalytics].sort((a, b) => a.average - b.average).slice(0, 5);
    const improvingHabits = habitAnalytics.filter((h) => h.trendDelta > 0).sort((a, b) => b.trendDelta - a.trendDelta).slice(0, 5);
    const decliningHabits = habitAnalytics.filter((h) => h.trendDelta < 0).sort((a, b) => a.trendDelta - b.trendDelta).slice(0, 5);

    return {
      meta: {
        trackedDays: evaluatedDays.length,
        totalRecords: dailyRecords.length
      },
      overall: {
        dailyAvg,
        weeklyAvg,
        monthlyAvg,
        yearlyAvg,
        bestDay,
        lowestDay,
        trend: overallTrend
      },
      categories: {
        list: categoryAnalytics,
        strongest: strongestCategory,
        weakest: weakestCategory
      },
      habits: {
        list: habitAnalytics,
        best: bestHabits,
        lowest: lowestHabits,
        improving: improvingHabits,
        declining: decliningHabits
      },
      comparisons: [
        { label: 'Weekly', currentLabel: 'This Week', previousLabel: 'Last Week', current: weeklyAvg, previous: lastWeeklyAvg },
        { label: 'Monthly', currentLabel: 'This Month', previousLabel: 'Last Month', current: monthlyAvg, previous: lastMonthlyAvg },
        { label: 'Yearly', currentLabel: 'This Year', previousLabel: 'Last Year', current: yearlyAvg, previous: lastYearlyAvg }
      ]
    };
  }

  global.AppEngine = {
    isHabitScheduledOnDate,
    evaluateDate,
    buildUpdatedDailyRecord,
    computeAnalytics
  };
})(window);
