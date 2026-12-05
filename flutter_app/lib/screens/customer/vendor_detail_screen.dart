import 'package:flutter/material.dart';
import '../../core/api_client.dart';

class VendorDetailScreen extends StatefulWidget {
  final int vendorId;
  const VendorDetailScreen({super.key, required this.vendorId});

  @override
  State<VendorDetailScreen> createState() => _VendorDetailScreenState();
}

class _VendorDetailScreenState extends State<VendorDetailScreen> {
  Map<String, dynamic>? vendor;
  int? selectedPackageId;
  DateTime? eventDate;
  final TextEditingController detailsCtrl = TextEditingController();
  bool loading = true;
  bool submitting = false;

  @override
  void initState() {
    super.initState();
    _loadDetails();
  }

  Future<void> _loadDetails() async {
    try {
      final res = await ApiClient.get('/vendors/${widget.vendorId}');
      setState(() {
        vendor = res['data'];
        final pkgs = (vendor?['packages'] as List?) ?? [];
        if (pkgs.isNotEmpty) {
          selectedPackageId = pkgs.first['id'];
        }
        loading = false;
      });
    } catch (e) {
      setState(() => loading = false);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }

  Future<void> _submitBooking() async {
    if (vendor == null) return;
    final mode = vendor!['booking_mode'];
    if (mode != 'remote_digital' && eventDate == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('يرجى تحديد تاريخ المناسبة أولاً')),
      );
      return;
    }

    setState(() => submitting = true);
    try {
      final res = await ApiClient.post('/bookings', {
        'vendor_id': widget.vendorId,
        if (selectedPackageId != null) 'package_id': selectedPackageId,
        if (eventDate != null) 'event_date': eventDate!.toIso8601String().split('T').first,
        'event_details': detailsCtrl.text.trim(),
      });

      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(res['message'] ?? 'تم إرسال الطلب بنجاح')),
      );
      Navigator.pop(context);
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    } finally {
      if (mounted) setState(() => submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (loading) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (vendor == null) {
      return const Scaffold(body: Center(child: Text('تعذر تحميل بيانات المزود')));
    }

    final mode = vendor!['booking_mode'];
    final packages = (vendor!['packages'] as List?) ?? [];
    final portfolio = (vendor!['portfolio'] as List?) ?? [];

    return Scaffold(
      appBar: AppBar(title: Text(vendor!['brand_name'] ?? '')),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(vendor!['bio'] ?? 'لا توجد نبذة مضافة بعد.', style: const TextStyle(fontSize: 15)),
            const SizedBox(height: 16),

            if (packages.isNotEmpty) ...[
              const Text('الباقات المتاحة:', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
              const SizedBox(height: 8),
              ...packages.map((p) => RadioListTile<int>(
                    value: p['id'],
                    groupValue: selectedPackageId,
                    title: Text('${p['title']} — ${p['price']} ر.ي'),
                    subtitle: Text(p['description'] ?? ''),
                    onChanged: (val) => setState(() => selectedPackageId = val),
                  )),
              const Divider(height: 24),
            ],

            if (portfolio.isNotEmpty) ...[
              const Text('معرض الأعمال والنماذج:', style: TextStyle(fontWeight: FontWeight.bold, fontSize: 16)),
              const SizedBox(height: 8),
              ...portfolio.map((item) {
                final type = item['media_type'];
                final icon = type == 'video'
                    ? Icons.videocam
                    : type == 'audio'
                        ? Icons.audiotrack
                        : Icons.image;
                return ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: Icon(icon, color: const Color(0xFF0F6B5B)),
                  title: Text(item['caption'] ?? 'نموذج عمل ($type)'),
                  subtitle: Text(item['media_url'] ?? '', maxLines: 1, overflow: TextOverflow.ellipsis),
                );
              }),
              const Divider(height: 24),
            ],

            if (mode != 'remote_digital') ...[
              ListTile(
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.event),
                title: Text(
                  eventDate == null
                      ? 'اختر تاريخ المناسبة'
                      : 'التاريخ المختار: ${eventDate!.toIso8601String().split('T').first}',
                ),
                trailing: ElevatedButton(
                  onPressed: () async {
                    final picked = await showDatePicker(
                      context: context,
                      initialDate: DateTime.now().add(const Duration(days: 3)),
                      firstDate: DateTime.now(),
                      lastDate: DateTime.now().add(const Duration(days: 365)),
                    );
                    if (picked != null) setState(() => eventDate = picked);
                  },
                  child: const Text('تحديد'),
                ),
              ),
              const SizedBox(height: 12),
            ],

            TextField(
              controller: detailsCtrl,
              maxLines: 3,
              decoration: InputDecoration(
                labelText: mode == 'quote_request'
                    ? 'تفاصيل المناسبة (المكان، مدة الفقرة، عدد الحضور، نوع الصوتيات...)'
                    : mode == 'remote_digital'
                        ? 'تفاصيل المونتاج المطلوب ورابط المواد الخام'
                        : 'ملاحظات إضافية للمزود (اختياري)',
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
              ),
            ),
            const SizedBox(height: 20),

            SizedBox(
              width: double.infinity,
              height: 48,
              child: FilledButton(
                onPressed: submitting ? null : _submitBooking,
                child: submitting
                    ? const CircularProgressIndicator(color: Colors.white)
                    : Text(
                        mode == 'quote_request'
                            ? 'إرسال طلب عرض سعر'
                            : mode == 'remote_digital'
                                ? 'طلب خدمة المونتاج'
                                : 'تأكيد الحجز والانتقال للعربون',
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
