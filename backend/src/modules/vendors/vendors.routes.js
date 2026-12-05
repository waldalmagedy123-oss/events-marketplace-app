const router = require('express').Router();
const {
  getCategories,
  upsertVendorProfile,
  searchVendors,
  getVendorDetails,
  getAvailability,
  updateMyAvailability,
} = require('./vendors.controller');
const {
  getMyPackages,
  createPackage,
  updatePackage,
  getMyPortfolio,
  addPortfolioItem,
  deletePortfolioItem,
} = require('./catalog.controller');
const { authenticate } = require('../../middlewares/auth');

router.get('/categories', getCategories);
router.get('/vendors', searchVendors);
router.get('/vendors/:id', getVendorDetails);
router.get('/vendors/:id/availability', getAvailability);

router.post('/vendors/profile', authenticate, upsertVendorProfile);
router.put('/vendors/me/availability', authenticate, updateMyAvailability);

router.get('/vendors/me/packages', authenticate, getMyPackages);
router.post('/vendors/me/packages', authenticate, createPackage);
router.patch('/vendors/me/packages/:packageId', authenticate, updatePackage);

router.get('/vendors/me/portfolio', authenticate, getMyPortfolio);
router.post('/vendors/me/portfolio', authenticate, addPortfolioItem);
router.delete('/vendors/me/portfolio/:itemId', authenticate, deletePortfolioItem);

module.exports = router;
