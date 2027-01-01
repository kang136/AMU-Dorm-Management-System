export const pageFields = {
  admin: {
    Students: [
      { key: "name", label: "Student name", required: true },
      { key: "department", label: "Department", required: true },
      { key: "year", label: "Year of study", type: "number", required: true },
      { key: "room", label: "Room", displayOnly: true },
      { key: "status", label: "Status", type: "select", options: ["Active", "Pending", "Inactive"] }
    ],
    Dormitories: [
      { key: "name", label: "Dormitory name", required: true },
      { key: "location", label: "Campus / location", required: true },
      { key: "blocks", label: "Block code", required: true, readOnly: true },
      { key: "genderPolicy", label: "Gender policy", type: "select", options: ["Mixed", "Male", "Female"], required: true },
      { key: "capacity", label: "Bed capacity", type: "number", displayOnly: true },
      { key: "occupied", label: "Occupied beds", displayOnly: true },
      { key: "freeBeds", label: "Free beds", displayOnly: true },
      { key: "occupancyPercent", label: "Occupancy %", displayOnly: true },
      { key: "dormitoryCount", label: "Dormitories", displayOnly: true },
      { key: "availableDormitories", label: "Available dormitories", displayOnly: true },
      { key: "fullDormitories", label: "Full dormitories", displayOnly: true },
      { key: "maintenanceDormitories", label: "Under maintenance", displayOnly: true },
      { key: "supervisor", label: "Supervisor", displayOnly: true },
      { key: "status", label: "Status", type: "select", options: ["Open", "Temporarily closed"] }
    ],
    Rooms: [
      { key: "block", label: "Block", displayOnly: true },
      { key: "roomNumber", label: "Room number", required: true, readOnly: true },
      { key: "dormitory", label: "Dormitory", required: true },
      { key: "floorName", label: "Floor label", displayOnly: true },
      { key: "floor", label: "Floor", type: "number", required: true },
      { key: "beds", label: "Beds", type: "number", required: true },
      { key: "occupied", label: "Occupied beds", type: "number", displayOnly: true },
      { key: "freeBeds", label: "Free beds", displayOnly: true },
      { key: "status", label: "Status", type: "select", options: ["Available", "Under maintenance", "Closed"] }
    ],
    Allocations: [
      { key: "student", label: "Student name", required: true, readOnly: true },
      { key: "studentId", label: "Student ID", required: true, readOnly: true },
      { key: "room", label: "Room", required: true, readOnly: true },
      { key: "bed", label: "Bed", required: true, readOnly: true },
      { key: "status", label: "Status", type: "select", options: ["Active", "Pending", "Ended"] },
      { key: "allocated", label: "Allocation date", type: "date", required: true }
    ],
  },
  student: {
    Complaints: [
      { key: "category", label: "Category", type: "select", options: ["Noise", "Room condition", "Shared facilities", "Other"], required: true },
      { key: "details", label: "Describe the issue", type: "textarea", required: true },
      { key: "submitted", label: "Date", type: "date", required: true },
      { key: "status", label: "Status", type: "select", options: ["Submitted", "Under Review", "Resolved"] }
    ]
  },
  proctor: {
    Students: [
      { key: "name", label: "Full name", required: true, readOnly: true },
      { key: "id", label: "Student ID", readOnly: true },
      { key: "sex", label: "Sex", readOnly: true },
      { key: "department", label: "Department", readOnly: true },
      { key: "year", label: "Year", readOnly: true },
      { key: "batch", label: "Batch", readOnly: true },
      { key: "phone", label: "Phone", readOnly: true },
      { key: "block", label: "Block", readOnly: true },
      { key: "floor", label: "Floor", readOnly: true },
      { key: "dormitory", label: "Dormitory", readOnly: true },
      { key: "room", label: "Room", required: true, readOnly: true },
      { key: "accountStatus", label: "Account status", displayOnly: true },
      { key: "attendance", label: "Attendance", type: "select", options: ["Present", "Absent"] }
    ],
    Rooms: [
      { key: "room", label: "Room", required: true, readOnly: true },
      { key: "capacity", label: "Capacity", type: "number", displayOnly: true },
      { key: "occupants", label: "Occupants", type: "number", displayOnly: true },
      { key: "inspection", label: "Inspection", type: "select", options: ["Good", "Needs attention", "Cleaning"] },
      { key: "notes", label: "Inspection notes", type: "textarea" }
    ],
    Complaints: [
      { key: "student", label: "Student", required: true, readOnly: true },
      { key: "room", label: "Room", required: true, readOnly: true },
      { key: "issue", label: "Issue", type: "textarea", required: true, readOnly: true },
      { key: "reported", label: "Reported", type: "date", required: true, readOnly: true },
      { key: "status", label: "Status", type: "select", options: ["New", "Under Review", "Referred", "Resolved"] }
    ]
  },
  maintenance: {
    Maintenance: [
      { key: "issue", label: "Issue", required: true },
      { key: "location", label: "Location", required: true },
      { key: "priority", label: "Priority", type: "select", options: ["Low", "Medium", "High"] },
      { key: "assignedTo", label: "Assigned to", required: true },
      { key: "status", label: "Status", type: "select", options: ["Pending", "In Progress", "Completed"] },
      { key: "reported", label: "Reported", type: "date", required: true }
    ]
  }
};
