const router = require('express').Router();
const { listVendorsForAdmin, reviewVendor, getOverviewStats } = require('./admin.controller');
const { authenticate, authorize } = require('../../middlewares/auth');

router.use(authenticate, authorize('admin'));

router.get('/admin/overview', getOverviewStats);
router.get('/admin/vendors', listVendorsForAdmin);
router.patch('/admin/vendors/:id/review', reviewVendor);

module.exports = router;
