import 'package:flutter/material.dart';
import '../../core/api_client.dart';

class MyEventsScreen extends StatefulWidget {
  const MyEventsScreen({super.key});

  @override
  State<MyEventsScreen> createState() => _MyEventsScreenState();
}

class _MyEventsScreenState extends State<MyEventsScreen> {
  List<dynamic> events = [];
  bool loading = true;

  @override
  void initState() {
    super.initState();
    _loadEvents();
  }

  Future<void> _loadEvents() async {
    setState(() => loading = true);
    try {
      final res = await ApiClient.get('/events/my');
      setState(() => events = res['data'] ?? []);
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _createEventDialog() async {
    final titleCtrl = TextEditingController();
    final typeCtrl = TextEditingController(text: 'زفاف');
    DateTime pickedDate = DateTime.now().add(const Duration(days: 14));

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('إنشاء مناسبة جديدة'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: titleCtrl,
              decoration: const InputDecoration(labelText: 'عنوان المناسبة (مثال: حفل زفاف)'),
            ),
            const SizedBox(height: 8),
            TextField(
              controller: typeCtrl,
              decoration: const InputDecoration(labelText: 'نوع المناسبة'),
            ),
            const SizedBox(height: 8),
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text('التاريخ: ${pickedDate.toIso8601String().split('T').first}'),
              trailing: const Icon(Icons.calendar_today),
              onTap: () async {
                final d = await showDatePicker(
                  context: ctx,
                  initialDate: pickedDate,
                  firstDate: DateTime.now(),
                  lastDate: DateTime.now().add(const Duration(days: 365)),
                );
                if (d != null) pickedDate = d;
              },
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('إنشاء')),
        ],
      ),
    );

    if (ok != true || titleCtrl.text.trim().isEmpty) return;

    await ApiClient.post('/events', {
      'event_title': titleCtrl.text.trim(),
      'event_type': typeCtrl.text.trim(),
      'event_date': pickedDate.toIso8601String().split('T').first,
      'governorate': 'إب',
    });

    await _loadEvents();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('مخطط المناسبات المجمّعة')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _createEventDialog,
        icon: const Icon(Icons.add),
        label: const Text('مناسبة جديدة'),
      ),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : events.isEmpty
              ? const Center(child: Text('لا توجد مناسبات بعد، أضف مناسبتك لتجميع الخدمات'))
              : ListView.builder(
                  padding: const EdgeInsets.all(12),
                  itemCount: events.length,
                  itemBuilder: (context, index) {
                    final ev = events[index];
                    return Card(
                      color: Colors.white,
                      margin: const EdgeInsets.only(bottom: 10),
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${ev['event_title']} (${ev['event_type'] ?? ''})',
                              style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                            ),
                            const SizedBox(height: 4),
                            Text('التاريخ: ${ev['event_date']} • المحافظة: ${ev['governorate']}'),
                            const SizedBox(height: 6),
                            Text(
                              'عدد الخدمات: ${ev['items_count']} • الإجمالي: ${ev['total_estimated_or_agreed']} ر.ي • العربون: ${ev['total_deposit']} ر.ي',
                              style: const TextStyle(
                                color: Color(0xFF0F6B5B),
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
    );
  }
}
