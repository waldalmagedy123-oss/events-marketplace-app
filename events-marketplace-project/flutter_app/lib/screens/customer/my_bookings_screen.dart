import 'package:flutter/material.dart';
import '../../core/api_client.dart';
import '../shared/booking_chat_screen.dart';

class MyBookingsScreen extends StatefulWidget {
  const MyBookingsScreen({super.key});

  @override
  State<MyBookingsScreen> createState() => _MyBookingsScreenState();
}

class _MyBookingsScreenState extends State<MyBookingsScreen> {
  List<dynamic> bookings = [];
  bool loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => loading = true);
    try {
      final res = await ApiClient.get('/bookings/my');
      setState(() => bookings = res['data'] ?? []);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
        );
      }
    } finally {
      if (mounted) setState(() => loading = false);
    }
  }

  Future<void> _acceptQuote(int bookingId) async {
    await ApiClient.post('/bookings/$bookingId/accept-quote', {});
    await _load();
  }

  Future<void> _payDeposit(Map<String, dynamic> b) async {
    final amount = double.tryParse('${b['deposit_amount'] ?? 0}') ?? 0;
    await ApiClient.post('/payments/deposit', {
      'booking_id': b['id'],
      'amount': amount > 0 ? amount : 10000,
      'payment_method': 'karimi',
    });
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('تم دفع العربون وتثبيت الموعد بنجاح')),
    );
    await _load();
  }

  Future<void> _openReviewDialog(Map<String, dynamic> b) async {
    int selectedRating = 5;
    final commentCtrl = TextEditingController();

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: Text('تقييم ${b['brand_name'] ?? 'مقدم الخدمة'}'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<int>(
                value: selectedRating,
                decoration: const InputDecoration(labelText: 'التقييم (من 1 إلى 5)'),
                items: [5, 4, 3, 2, 1]
                    .map((r) => DropdownMenuItem(value: r, child: Text('$r نجوم')))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setDialogState(() => selectedRating = v);
                },
              ),
              const SizedBox(height: 10),
              TextField(
                controller: commentCtrl,
                maxLines: 2,
                decoration: const InputDecoration(labelText: 'تعليقك (اختياري)'),
              ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('إلغاء')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('إرسال')),
          ],
        ),
      ),
    );

    if (ok != true) return;
    try {
      await ApiClient.post('/reviews', {
        'booking_id': b['id'],
        'rating': selectedRating,
        'comment': commentCtrl.text.trim(),
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('تم إرسال تقييمك بنجاح')),
      );
      await _load();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e.toString().replaceFirst('Exception: ', ''))),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('حجوزاتي وطلباتي')),
      body: loading
          ? const Center(child: CircularProgressIndicator())
          : ListView.builder(
              padding: const EdgeInsets.all(12),
              itemCount: bookings.length,
              itemBuilder: (context, index) {
                final b = bookings[index];
                final status = b['status'];
                final canReview = ['confirmed', 'in_progress', 'delivered', 'completed'].contains(status);

                return Card(
                  color: Colors.white,
                  margin: const EdgeInsets.only(bottom: 10),
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${b['brand_name']} (${b['category_name']})',
                          style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 16),
                        ),
                        const SizedBox(height: 4),
                        Text('التاريخ: ${b['event_date'] ?? 'عن بُعد'} • الحالة: $status'),
                        if (b['quoted_price'] != null)
                          Text('السعر المعروض: ${b['quoted_price']} ر.ي'),
                        if (b['deposit_amount'] != null)
                          Text('العربون المطلوب: ${b['deposit_amount']} ر.ي'),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            if (status == 'quote_sent')
                              FilledButton(
                                onPressed: () => _acceptQuote(b['id']),
                                child: const Text('قبول عرض السعر'),
                              ),
                            if (status == 'awaiting_deposit')
                              FilledButton.icon(
                                onPressed: () => _payDeposit(b),
                                icon: const Icon(Icons.payments),
                                label: const Text('دفع العربون وتثبيت الحجز'),
                              ),
                            OutlinedButton.icon(
                              onPressed: () => Navigator.push(
                                context,
                                MaterialPageRoute(
                                  builder: (_) => BookingChatScreen(
                                    bookingId: b['id'],
                                    title: 'محادثة: ${b['brand_name'] ?? 'الطلب'}',
                                  ),
                                ),
                              ),
                              icon: const Icon(Icons.chat_bubble_outline),
                              label: const Text('المحادثة'),
                            ),
                            if (canReview)
                              OutlinedButton.icon(
                                onPressed: () => _openReviewDialog(b),
                                icon: const Icon(Icons.star_outline),
                                label: const Text('تقييم'),
                              ),
                          ],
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
