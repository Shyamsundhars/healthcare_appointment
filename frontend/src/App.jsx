import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';

import Home from './pages/Home';
import NotFound from './pages/NotFound';
import CalendarConnected from './pages/CalendarConnected';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';

import PatientDashboard from './pages/patient/PatientDashboard';
import DoctorSearch from './pages/patient/DoctorSearch';
import DoctorAvailability from './pages/patient/DoctorAvailability';
import SymptomForm from './pages/patient/SymptomForm';
import MyAppointments from './pages/patient/MyAppointments';
import AppointmentDetail from './pages/patient/AppointmentDetail';

import DoctorDashboard from './pages/doctor/DoctorDashboard';
import DoctorAppointments from './pages/doctor/DoctorAppointments';
import DoctorAppointmentDetail from './pages/doctor/DoctorAppointmentDetail';

import AdminDashboard from './pages/admin/AdminDashboard';
import CreateDoctor from './pages/admin/CreateDoctor';
import DoctorManagement from './pages/admin/DoctorManagement';

export default function App() {
  return (
    <div className="min-h-screen bg-canvas">
      <Navbar />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/calendar-connected" element={<CalendarConnected />} />

        {/* Patient portal */}
        <Route path="/patient" element={<ProtectedRoute roles={['PATIENT']}><PatientDashboard /></ProtectedRoute>} />
        <Route path="/patient/doctors" element={<ProtectedRoute roles={['PATIENT']}><DoctorSearch /></ProtectedRoute>} />
        <Route path="/patient/doctors/:doctorId" element={<ProtectedRoute roles={['PATIENT']}><DoctorAvailability /></ProtectedRoute>} />
        <Route path="/patient/appointments" element={<ProtectedRoute roles={['PATIENT']}><MyAppointments /></ProtectedRoute>} />
        <Route path="/patient/appointments/:appointmentId/symptoms" element={<ProtectedRoute roles={['PATIENT']}><SymptomForm /></ProtectedRoute>} />
        <Route path="/patient/appointments/:appointmentId" element={<ProtectedRoute roles={['PATIENT']}><AppointmentDetail /></ProtectedRoute>} />

        {/* Doctor portal */}
        <Route path="/doctor" element={<ProtectedRoute roles={['DOCTOR']}><DoctorDashboard /></ProtectedRoute>} />
        <Route path="/doctor/appointments" element={<ProtectedRoute roles={['DOCTOR']}><DoctorAppointments /></ProtectedRoute>} />
        <Route path="/doctor/appointments/:appointmentId" element={<ProtectedRoute roles={['DOCTOR']}><DoctorAppointmentDetail /></ProtectedRoute>} />

        {/* Admin portal */}
        <Route path="/admin" element={<ProtectedRoute roles={['ADMIN']}><AdminDashboard /></ProtectedRoute>} />
        <Route path="/admin/doctors/new" element={<ProtectedRoute roles={['ADMIN']}><CreateDoctor /></ProtectedRoute>} />
        <Route path="/admin/doctors/:doctorId" element={<ProtectedRoute roles={['ADMIN']}><DoctorManagement /></ProtectedRoute>} />

        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  );
}
