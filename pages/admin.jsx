import React from 'react'; import { Route, Routes } from 'react-router-dom'; import { boot } from './boot.jsx'; import Admin from '../client/src/admin/Admin.jsx';
boot({ roles:['admin'], router:1, view:p => <Routes><Route path="/admin/*" element={<Admin {...p} />} /></Routes> });
